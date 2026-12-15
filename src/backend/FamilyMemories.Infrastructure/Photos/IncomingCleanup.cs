using FamilyMemories.Domain.Photos;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace FamilyMemories.Infrastructure.Photos;

/// <summary>
/// Deletes unfinished uploads and staged renditions when the API starts (SPEC-005 plan §4 and §6).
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
            // The API names its incoming files by ID. Anything else was put there by a person.
            if (Guid.TryParse(file.Name, out var id) == true
                && file.LastWriteTimeUtc < limit
                && TryDelete(file, id) == true)
            {
                count++;
            }
        }

        if (count > 0)
        {
            logger.LogInformation("Deleted unfinished photo files. Count={Count}", count);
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
            logger.LogWarning(exception, "An unfinished photo file could not be deleted. Id={Id}", id);
            return false;
        }
    }
}
