using FamilyMemories.Application.Posts;
using FamilyMemories.Domain.Photos;
using FamilyMemories.Domain.Posts;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.Infrastructure.Persistence;

public sealed class PostStore(FamilyMemoriesDbContext context) : IPostStore
{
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

    public async Task<PostView?> FindAsync(Guid id, CancellationToken cancellationToken)
    {
        var found = await context.Posts.AsNoTracking()
            .Where(post => post.Id == id)
            .Join(
                context.Members.AsNoTracking(),
                post => post.AuthorId,
                member => member.Id,
                (post, member) => new { Post = post, member.Name })
            .SingleOrDefaultAsync(cancellationToken);
        if (found is null)
        {
            return null;
        }

        var photos = await context.PostPhotos.AsNoTracking()
            .Where(link => link.PostId == id)
            .Join(
                context.Photos.AsNoTracking(),
                link => link.PhotoId,
                photo => photo.Id,
                (link, photo) => new { link.Position, Photo = photo })
            .OrderBy(row => row.Position)
            .Select(row => row.Photo)
            .ToListAsync(cancellationToken);
        return new PostView(found.Post, found.Name, photos);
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
