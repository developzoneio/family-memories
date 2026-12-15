using FamilyMemories.Domain.Photos;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace FamilyMemories.Infrastructure.Photos;

/// <summary>
/// Deletes the uploads that were never finished, when the API starts (SPEC-005 plan §4).
/// </summary>
public sealed class IncomingCleanup(
    IOptions<PhotoStorageOptions> options,
    TimeProvider clock,
    ILogger<IncomingCleanup> logger) : IHostedService
{
    private static readonly TimeSpan _maxAge = TimeSpan.FromDays(1);

    public Task StartAsync(CancellationToken cancellationToken)
    {
        // The folder exists: the options were validated before any hosted service starts
        var folder = new DirectoryInfo(Path.Combine(options.Value.Folder!, PhotoPaths.INCOMING_FOLDER));
        var limit = (clock.GetUtcNow() - _maxAge).UtcDateTime;
        var count = 0;
        foreach (var file in folder.EnumerateFiles())
        {
            // Only files named by an ID are uploads. Anything else was put there by a person.
            if (Guid.TryParse(file.Name, out var id) == true
                && file.LastWriteTimeUtc < limit
                && TryDelete(file, id) == true)
            {
                count++;
            }
        }

        if (count > 0)
        {
            logger.LogInformation("Deleted unfinished uploads. Count={Count}", count);
        }

        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken)
    {
        return Task.CompletedTask;
    }

    private bool TryDelete(FileInfo file, Guid id)
    {
        try
        {
            file.Delete();
            return true;
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            // It takes some space until the next start, which is no reason to keep the family out
            logger.LogWarning(exception, "An unfinished upload could not be deleted. Id={Id}", id);
            return false;
        }
    }
}
