using FamilyMemories.Application.Posts;
using FamilyMemories.Domain.Photos;
using FamilyMemories.Domain.Posts;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.Infrastructure.Persistence;

public sealed class PostStore(FamilyMemoriesDbContext context) : IPostStore
{
    private static readonly IReadOnlyDictionary<ReactionKind, int> _noReactions = new Dictionary<ReactionKind, int>();

    public async Task<(Post Post, IReadOnlyList<Guid> PhotoIds)?> AddAsync(
        Post post, IReadOnlyList<PostPhoto> photos, CancellationToken cancellationToken)
    {
        await using var transaction = await context.Database.BeginTransactionAsync(cancellationToken);

        // One new post of a person at a time. The same request, or another one for the same photo, waits here and then
        // sees what the first has saved. Only its uploader can post a photo, so nobody else can interfere.
        await context.Database.ExecuteSqlAsync(
            $"SELECT FROM members WHERE id = {post.AuthorId} FOR NO KEY UPDATE", cancellationToken);
        var existing = await context.Posts.AsNoTracking().SingleOrDefaultAsync(
            row => row.AuthorId == post.AuthorId && row.RequestId == post.RequestId, cancellationToken);
        if (existing is not null)
        {
            var existingPhotoIds = await context.PostPhotos
                .Where(link => link.PostId == existing.Id)
                .OrderBy(link => link.Position)
                .Select(link => link.PhotoId)
                .ToListAsync(cancellationToken);
            return (existing, existingPhotoIds);
        }

        await EnsureAvailableAsync(photos.Select(link => link.PhotoId).ToArray(), post.AuthorId, cancellationToken);
        context.Posts.Add(post);
        context.PostPhotos.AddRange(photos);
        await context.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return null;
    }

    public async Task<PostView?> FindAsync(Guid id, Guid viewerId, CancellationToken cancellationToken)
    {
        var found = await ReadAsync(
            context.Posts.Where(post => post.Id == id), count: 1, viewerId, cancellationToken);
        return found.SingleOrDefault();
    }

    public Task<IReadOnlyList<PostView>> ListAsync(
        PostCursor? after, int count, Guid viewerId, CancellationToken cancellationToken)
    {
        var posts = context.Posts.AsQueryable();
        if (after is not null)
        {
            // A row comparison, which the index on (created_at, id) answers directly
            posts = posts.Where(post => EF.Functions.LessThan(
                ValueTuple.Create(post.CreatedAt, post.Id), ValueTuple.Create(after.CreatedAt, after.Id)));
        }

        return ReadAsync(posts, count, viewerId, cancellationToken);
    }

    public Task<IReadOnlyList<PostView>> ListByDateAsync(
        TimelineMonth? month, TimelineCursor? after, int count, Guid viewerId, CancellationToken cancellationToken)
    {
        var posts = context.Posts.AsQueryable();
        if (month is not null)
        {
            // The last day itself, so that nothing needs the first day of a month after December 9999
            var lastDay = month.LastDay;
            posts = posts.Where(post => post.Date <= lastDay);
        }

        if (after is not null)
        {
            // A row comparison, which the index on (post_date, id) answers directly
            posts = posts.Where(post => EF.Functions.LessThan(
                ValueTuple.Create(post.Date, post.Id), ValueTuple.Create(after.Date, after.Id)));
        }

        return ReadAsync(posts, count, viewerId, cancellationToken, isOrderedByDate: true);
    }

    public async Task<IReadOnlyList<TimelineMonth>> ListMonthsAsync(CancellationToken cancellationToken)
    {
        // Only the months, and not the posts, leave the database
        var months = await context.Posts.AsNoTracking()
            .Where(post => context.PostPhotos.Any(link => link.PostId == post.Id))
            .Select(post => new { post.Date.Year, post.Date.Month })
            .Distinct()
            .OrderByDescending(row => row.Year)
            .ThenByDescending(row => row.Month)
            .ToListAsync(cancellationToken);
        return months.Select(row => new TimelineMonth(row.Year, row.Month)).ToList();
    }

    public async Task<bool> ChangeAsync(Guid id, Action<Post> change, CancellationToken cancellationToken)
    {
        await using var transaction = await context.Database.BeginTransactionAsync(cancellationToken);
        var post = await LockAsync(id, cancellationToken);
        if (post is null)
        {
            return false;
        }

        change(post);
        await context.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return true;
    }

    public async Task<IReadOnlyList<Photo>?> DeleteAsync(Guid id, Action<Post, bool> ensure, bool withPhotos)
    {
        var none = CancellationToken.None;
        await using var transaction = await context.Database.BeginTransactionAsync(none);
        var post = await LockAsync(id, none);
        if (post is null)
        {
            return null;
        }

        // Giving the author access again waits until this deletion is saved (SPEC-007 plan §5)
        var revocations = await context.Database
            .SqlQuery<bool>(
                $"SELECT revoked_at IS NOT NULL AS \"Value\" FROM members WHERE id = {post.AuthorId} FOR SHARE")
            .ToListAsync(none);
        ensure(post, revocations.Single());

        // After the post, as every deletion locks them: a worker that renders one of them is waited for
        List<Photo> photos = withPhotos == true
            ? await context.Photos
                .FromSql($"""
                    SELECT * FROM photos
                    WHERE id IN (SELECT photo_id FROM post_photos WHERE post_id = {id})
                    ORDER BY id FOR UPDATE
                    """)
                .AsNoTracking()
                .ToListAsync(none)
            : [];

        // Its links, comments and reactions go with it
        await context.Posts.Where(row => row.Id == id).ExecuteDeleteAsync(none);
        var photoIds = photos.Select(photo => photo.Id).ToArray();
        await context.Photos.Where(photo => photoIds.Contains(photo.Id)).ExecuteDeleteAsync(none);
        await transaction.CommitAsync(none);
        return photos;
    }

    /// <summary>
    /// Locks the post until the transaction ends, so that nobody else changes or deletes it, or deletes one of its
    /// photos, meanwhile.
    /// </summary>
    /// <returns>The post, tracked, or <c>null</c> if it does not exist or has no photos left.</returns>
    private async Task<Post?> LockAsync(Guid id, CancellationToken cancellationToken)
    {
        var posts = await context.Posts
            .FromSql($"SELECT * FROM posts WHERE id = {id} FOR UPDATE")
            .ToListAsync(cancellationToken);
        var post = posts.SingleOrDefault();
        if (post is null || await context.PostPhotos.AnyAsync(link => link.PostId == id, cancellationToken) == false)
        {
            return null;
        }

        return post;
    }

    /// <summary>
    /// Reads the newest of these posts in three queries, whatever their number: the posts, their photos, and their
    /// reactions.
    /// </summary>
    /// <param name="isOrderedByDate">Newest date first, and not newest posted first.</param>
    private async Task<IReadOnlyList<PostView>> ReadAsync(
        IQueryable<Post> posts, int count, Guid viewerId, CancellationToken cancellationToken,
        bool isOrderedByDate = false)
    {
        // A post whose last photo was deleted is never shown
        var joined = posts.AsNoTracking()
            .Where(post => context.PostPhotos.Any(link => link.PostId == post.Id))
            .Join(
                context.Members.AsNoTracking(),
                post => post.AuthorId,
                member => member.Id,
                (post, member) => new
                {
                    Post = post,
                    member.Name,
                    IsAuthorRevoked = member.RevokedAt != null,
                    CommentCount = context.Comments.Count(comment => comment.PostId == post.Id),
                    MyReaction = context.Reactions
                        .Where(reaction => reaction.PostId == post.Id && reaction.MemberId == viewerId)
                        .Select(reaction => (ReactionKind?)reaction.Kind)
                        .FirstOrDefault(),
                });
        var ordered = isOrderedByDate == true
            ? joined.OrderByDescending(row => row.Post.Date).ThenByDescending(row => row.Post.Id)
            : joined.OrderByDescending(row => row.Post.CreatedAt).ThenByDescending(row => row.Post.Id);
        var rows = await ordered.Take(count).ToListAsync(cancellationToken);
        if (rows.Count == 0)
        {
            return [];
        }

        var postIds = rows.Select(row => row.Post.Id).ToArray();
        var photos = await ReadPhotosAsync(postIds, cancellationToken);
        var reactions = await ReadReactionsAsync(postIds, cancellationToken);
        return rows
            .Select(row => new PostView(
                row.Post,
                row.Name,
                row.IsAuthorRevoked,
                photos[row.Post.Id].ToList(),
                row.CommentCount,
                reactions.GetValueOrDefault(row.Post.Id, _noReactions),
                row.MyReaction))
            .ToList();
    }

    /// <returns>The photos of each post, in the order in which they were chosen.</returns>
    private async Task<ILookup<Guid, Photo>> ReadPhotosAsync(Guid[] postIds, CancellationToken cancellationToken)
    {
        var photos = await context.PostPhotos.AsNoTracking()
            .Where(link => postIds.Contains(link.PostId))
            .Join(
                context.Photos.AsNoTracking(),
                link => link.PhotoId,
                photo => photo.Id,
                (link, photo) => new { link.PostId, link.Position, Photo = photo })
            .OrderBy(row => row.Position)
            .ToListAsync(cancellationToken);
        return photos.ToLookup(row => row.PostId, row => row.Photo);
    }

    /// <returns>For each post with reactions, how many people chose each kind, in the order of the kinds.</returns>
    private async Task<Dictionary<Guid, IReadOnlyDictionary<ReactionKind, int>>> ReadReactionsAsync(
        Guid[] postIds, CancellationToken cancellationToken)
    {
        var counts = await context.Reactions.AsNoTracking()
            .Where(reaction => postIds.Contains(reaction.PostId))
            .GroupBy(reaction => new { reaction.PostId, reaction.Kind })
            .Select(group => new { group.Key.PostId, group.Key.Kind, Count = group.Count() })
            .ToListAsync(cancellationToken);
        return counts
            .GroupBy(row => row.PostId)
            .ToDictionary(
                group => group.Key,
                IReadOnlyDictionary<ReactionKind, int> (group) => group
                    .OrderBy(row => row.Kind)
                    .ToDictionary(row => row.Kind, row => row.Count));
    }

    private async Task EnsureAvailableAsync(Guid[] photoIds, Guid authorId, CancellationToken cancellationToken)
    {
        // Held until the links are saved, so that none of the photos is deleted meanwhile. It waits for a deletion, but
        // not for the rendering of a photo (DEC-702).
        var photos = await context.Photos
            .FromSql($"SELECT * FROM photos WHERE id = ANY({photoIds}) ORDER BY id FOR KEY SHARE")
            .AsNoTracking()
            .ToListAsync(cancellationToken);
        if (photos.Count != photoIds.Length
            || photos.Any(photo => photo.UploaderId != authorId || photo.State == PhotoState.Failed)
            || await context.PostPhotos.AnyAsync(link => photoIds.Contains(link.PhotoId), cancellationToken) == true)
        {
            throw new PhotosUnavailableException();
        }
    }
}
