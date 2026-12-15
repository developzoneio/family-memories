using System.Data.Common;
using FamilyMemories.Infrastructure.Photos;

namespace FamilyMemories.Api.Photos;

public sealed class PhotoRenditionWorker(
    IServiceScopeFactory scopes,
    PhotoRenditionWakeup wakeup,
    ILogger<PhotoRenditionWorker> logger) : BackgroundService
{
    internal const int WORKERS = 2;

    private static readonly TimeSpan _pollInterval = TimeSpan.FromSeconds(5);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (stoppingToken.IsCancellationRequested == false)
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var queue = scope.ServiceProvider.GetRequiredService<PhotoRenditionQueue>();
                await queue.RequeueMissingAsync(stoppingToken);
                break;
            }
            catch (DbException)
            {
                logger.LogWarning("The photo worker could not check for missing renditions.");
                await Task.Delay(_pollInterval, stoppingToken);
            }
        }

        await Task.WhenAll(Enumerable.Range(0, WORKERS).Select(_ => RunSlotAsync(stoppingToken)));
    }

    private async Task RunSlotAsync(CancellationToken stoppingToken)
    {
        while (stoppingToken.IsCancellationRequested == false)
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var queue = scope.ServiceProvider.GetRequiredService<PhotoRenditionQueue>();
                if (await queue.RunNextAsync(stoppingToken) == true)
                {
                    continue;
                }
            }
            catch (DbException)
            {
                logger.LogWarning("The photo worker could not reach or update the photo queue.");
            }

            await wakeup.WaitAsync(_pollInterval, stoppingToken);
        }
    }
}
