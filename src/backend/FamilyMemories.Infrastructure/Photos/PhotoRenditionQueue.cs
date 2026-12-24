using FamilyMemories.Application.Photos;
using FamilyMemories.Domain.Photos;
using FamilyMemories.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace FamilyMemories.Infrastructure.Photos;

public sealed class PhotoRenditionQueue(
    FamilyMemoriesDbContext context,
    IPhotoStorage storage,
    IPhotoRenderer renderer,
    RetrySchedule schedule,
    TimeProvider clock,
    ILogger<PhotoRenditionQueue> logger)
{
    private const string INTERRUPTED = "interrupted";

    private static readonly TimeSpan _lease = TimeSpan.FromMinutes(5);

    public async Task RequeueMissingAsync(CancellationToken cancellationToken)
    {
        var ready = context.Photos.AsNoTracking().Where(photo => photo.State == PhotoState.Ready);
        var photos = await ready.ToListAsync(cancellationToken);
        var missing = photos.Where(photo => storage.HasRenditions(photo) == false).Select(photo => photo.Id).ToArray();
        if (missing.Length == 0)
        {
            return;
        }

        var now = clock.GetUtcNow();
        await ready.Where(photo => missing.Contains(photo.Id)).ExecuteUpdateAsync(row => row
            .SetProperty(photo => photo.State, PhotoState.Processing)
            .SetProperty(photo => photo.Attempts, 0)
            .SetProperty(photo => photo.NextAttemptAt, (DateTimeOffset?)now)
            .SetProperty(photo => photo.LockedUntil, (DateTimeOffset?)null)
            .SetProperty(photo => photo.Failure, (string?)null)
            .SetProperty(photo => photo.Width, (int?)null)
            .SetProperty(photo => photo.Height, (int?)null)
            .SetProperty(photo => photo.RenditionsBytes, (long?)null),
            cancellationToken);
    }

    public async Task<bool> RunNextAsync(CancellationToken cancellationToken)
    {
        await GiveUpInterruptedAsync(cancellationToken);

        // The try is counted here, and not with its result: a process that ends while rendering has no result. The next
        // tries are planned from the first one.
        var now = clock.GetUtcNow();
        var processing = nameof(PhotoState.Processing);
        var claims = await context.Photos.FromSql($"""
            UPDATE photos SET
                locked_until = {now + _lease},
                next_attempt_at = CASE WHEN attempts = 0 THEN {now} ELSE next_attempt_at END,
                attempts = attempts + 1
            WHERE id = (
                SELECT id FROM photos
                WHERE state = {processing} AND next_attempt_at <= {now} AND attempts < {RetrySchedule.MAX_ATTEMPTS}
                    AND (locked_until IS NULL OR locked_until <= {now})
                ORDER BY next_attempt_at, id
                LIMIT 1
                FOR UPDATE SKIP LOCKED
            )
            RETURNING *
            """).AsNoTracking().ToListAsync(cancellationToken);
        if (claims.SingleOrDefault() is not { } claim)
        {
            return false;
        }

        await ProcessAsync(claim);
        return true;
    }

    /// <summary>
    /// Fails the photos whose last try was started and never ended. One that is still being rendered keeps its row
    /// locked, and is skipped.
    /// </summary>
    private async Task GiveUpInterruptedAsync(CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var photos = await context.Photos.FromSql($"""
            UPDATE photos SET state = {nameof(PhotoState.Failed)}, failure = {INTERRUPTED},
                next_attempt_at = NULL, locked_until = NULL
            WHERE id IN (
                SELECT id FROM photos
                WHERE state = {nameof(PhotoState.Processing)} AND attempts >= {RetrySchedule.MAX_ATTEMPTS}
                    AND (locked_until IS NULL OR locked_until <= {now})
                FOR UPDATE SKIP LOCKED
            )
            RETURNING *
            """).AsNoTracking().ToListAsync(cancellationToken);
        foreach (var photo in photos)
        {
            logger.LogWarning("Photo rendition attempt failed. PhotoId={PhotoId} Code={Code}", photo.Id, INTERRUPTED);
        }
    }

    /// <summary>
    /// It cannot be cancelled: rendering cannot stop halfway, and at shutdown its result is still worth saving.
    /// </summary>
    private async Task ProcessAsync(Photo claim)
    {
        var cancellationToken = CancellationToken.None;
        await using var transaction = await context.Database.BeginTransactionAsync(cancellationToken);
        var processing = nameof(PhotoState.Processing);

        // Hold the row through file publication. An expired lease cannot let another worker render the same photo
        // while this transaction is alive, and a concurrent delete will remove the files after this finishes.
        // NO KEY, so that the photo can be posted meanwhile (SPEC-007 plan DEC-702).
        var photos = await context.Photos.FromSql($"""
            SELECT * FROM photos
            WHERE id = {claim.Id} AND locked_until = {claim.LockedUntil} AND state = {processing}
            FOR NO KEY UPDATE
            """).AsNoTracking().ToListAsync(cancellationToken);
        if (photos.Count == 0)
        {
            return;
        }

        var row = context.Photos.Where(photo => photo.Id == claim.Id);
        var (rendered, failure) = await RenderAsync(claim, cancellationToken);
        if (rendered is not null)
        {
            var bytes = (long)rendered.Large.Content.Length + rendered.Medium.Content.Length
                + rendered.Small.Content.Length;
            await row.ExecuteUpdateAsync(update => update
                .SetProperty(photo => photo.State, PhotoState.Ready)
                .SetProperty(photo => photo.Width, (int?)rendered.OriginalWidth)
                .SetProperty(photo => photo.Height, (int?)rendered.OriginalHeight)
                .SetProperty(photo => photo.RenditionsBytes, (long?)bytes)
                .SetProperty(photo => photo.NextAttemptAt, (DateTimeOffset?)null)
                .SetProperty(photo => photo.LockedUntil, (DateTimeOffset?)null)
                .SetProperty(photo => photo.Failure, (string?)null),
                cancellationToken);
        }
        else
        {
            var next = claim.NextAttemptAt + schedule.GetDelayAfter(claim.Attempts);
            var state = next.HasValue ? PhotoState.Processing : PhotoState.Failed;
            var finalFailure = next.HasValue ? null : failure;
            await row.ExecuteUpdateAsync(update => update
                .SetProperty(photo => photo.State, state)
                .SetProperty(photo => photo.NextAttemptAt, next)
                .SetProperty(photo => photo.LockedUntil, (DateTimeOffset?)null)
                .SetProperty(photo => photo.Failure, finalFailure),
                cancellationToken);
            logger.LogWarning("Photo rendition attempt failed. PhotoId={PhotoId} Code={Code}", claim.Id, failure);
        }

        await transaction.CommitAsync(cancellationToken);
    }

    private async Task<(RenderedPhoto? Rendered, string? Failure)> RenderAsync(
        Photo photo, CancellationToken cancellationToken)
    {
        try
        {
            var rendered = renderer.Render(storage.GetOriginalPath(photo), photo.OriginalFormat);
            await storage.SaveRenditionsAsync(photo, rendered, cancellationToken);
            return (rendered, null);
        }
        catch (UnreadablePhotoException)
        {
            return (null, "undecodable");
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            return (null, "storage");
        }
    }
}
