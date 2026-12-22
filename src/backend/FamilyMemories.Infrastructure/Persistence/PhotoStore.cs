using FamilyMemories.Application.Photos;
using FamilyMemories.Domain.Photos;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace FamilyMemories.Infrastructure.Persistence;

public sealed class PhotoStore(FamilyMemoriesDbContext context, ILogger<PhotoStore> logger) : IPhotoStore
{
    public async Task AddAsync(Photo photo)
    {
        context.Photos.Add(photo);
        try
        {
            await context.SaveChangesAsync(CancellationToken.None);
        }
        catch (Exception exception)
        {
            // So that the maintainer can find the original that may have no row
            logger.LogError(exception, "A photo could not be saved. Its original is kept. PhotoId={PhotoId}", photo.Id);
            throw;
        }
    }

    public Task<Photo?> FindAsync(Guid id, CancellationToken cancellationToken)
    {
        return context.Photos.AsNoTracking().SingleOrDefaultAsync(photo => photo.Id == id, cancellationToken);
    }

    public Task<bool> IsPostedAsync(Guid id, CancellationToken cancellationToken)
    {
        return context.PostPhotos.AnyAsync(link => link.PhotoId == id, cancellationToken);
    }

    public async Task<IReadOnlyList<MyPhoto>> ListByUploaderAsync(
        Guid uploaderId, CancellationToken cancellationToken)
    {
        return await context.Photos.AsNoTracking()
            .Where(photo => photo.UploaderId == uploaderId)
            .OrderByDescending(photo => photo.CreatedAt)
            .ThenByDescending(photo => photo.Id)
            .Select(photo => new
            {
                Photo = photo,
                PostId = context.PostPhotos
                    .Where(link => link.PhotoId == photo.Id)
                    .Select(link => (Guid?)link.PostId)
                    .FirstOrDefault(),
            })
            .Select(row => new MyPhoto(
                row.Photo,
                row.PostId,
                context.PostPhotos.Count(link => link.PostId == row.PostId)))
            .ToListAsync(cancellationToken);
    }

    public Task RetryAsync(Guid id, DateTimeOffset now, CancellationToken cancellationToken)
    {
        // One statement, so that it never undoes what the background work did at the same moment
        return context.Photos
            .Where(photo => photo.Id == id && photo.State == PhotoState.Failed)
            .ExecuteUpdateAsync(
                row => row
                    .SetProperty(photo => photo.State, PhotoState.Processing)
                    .SetProperty(photo => photo.Attempts, 0)
                    .SetProperty(photo => photo.NextAttemptAt, (DateTimeOffset?)now)
                    .SetProperty(photo => photo.LockedUntil, (DateTimeOffset?)null)
                    .SetProperty(photo => photo.Failure, (string?)null),
                cancellationToken);
    }

    public async Task<bool> DeleteAsync(Guid id, PhotoWarning expected)
    {
        var none = CancellationToken.None;
        await using var transaction = await context.Database.BeginTransactionAsync(none);
        var postId = await FindPostIdAsync(id);
        if (postId is not null)
        {
            // Before the photo, as every deletion locks them: of two deletions in one post, the second waits here and
            // then counts what the first has left
            await context.Database.ExecuteSqlAsync($"SELECT FROM posts WHERE id = {postId} FOR UPDATE", none);
        }

        // Waits for a worker that renders the photo, and keeps a new post from taking it meanwhile
        var locked = await context.Database
            .SqlQuery<Guid>($"SELECT id AS \"Value\" FROM photos WHERE id = {id} FOR UPDATE")
            .ToListAsync(none);
        if (locked.Count == 0)
        {
            return false;
        }

        // Posted, or taken out of its post, while this deletion waited
        if (await FindPostIdAsync(id) != postId)
        {
            throw new PhotoChangedException(id);
        }

        var actual = await GetWarningAsync(postId);
        if (actual != expected)
        {
            throw new PhotoChangedException(id);
        }

        // Its link goes with it
        await context.Photos.Where(photo => photo.Id == id).ExecuteDeleteAsync(none);
        if (actual == PhotoWarning.Last)
        {
            await context.Posts.Where(post => post.Id == postId).ExecuteDeleteAsync(none);
        }

        await transaction.CommitAsync(none);
        return true;
    }

    public async Task<(long Originals, long Renditions)> SumBytesAsync(CancellationToken cancellationToken)
    {
        var sums = await context.Photos
            .GroupBy(_ => 1)
            .Select(photos => new
            {
                Originals = photos.Sum(photo => photo.OriginalBytes),
                Renditions = photos.Sum(photo => photo.RenditionsBytes ?? 0),
            })
            .SingleOrDefaultAsync(cancellationToken);
        return sums is null ? (0, 0) : (sums.Originals, sums.Renditions);
    }

    private Task<Guid?> FindPostIdAsync(Guid photoId)
    {
        return context.PostPhotos
            .Where(link => link.PhotoId == photoId)
            .Select(link => (Guid?)link.PostId)
            .SingleOrDefaultAsync(CancellationToken.None);
    }

    /// <returns>What the warning before deleting a photo of this post has to say.</returns>
    private async Task<PhotoWarning> GetWarningAsync(Guid? postId)
    {
        if (postId is null)
        {
            return PhotoWarning.Unposted;
        }

        var count = await context.PostPhotos.CountAsync(link => link.PostId == postId, CancellationToken.None);
        return count == 1 ? PhotoWarning.Last : PhotoWarning.Posted;
    }
}
