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

    /// <summary>
    /// Reads the newest of these posts in three queries, whatever their number: the posts, their photos, and their
    /// reactions.
    /// </summary>
    private async Task<IReadOnlyList<PostView>> ReadAsync(
        IQueryable<Post> posts, int count, Guid viewerId, CancellationToken cancellationToken)
    {
        // A post whose last photo was deleted is never shown
        var rows = await posts.AsNoTracking()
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
                })
            .OrderByDescending(row => row.Post.CreatedAt)
            .ThenByDescending(row => row.Post.Id)
            .Take(count)
            .ToListAsync(cancellationToken);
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
