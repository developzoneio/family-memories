namespace FamilyMemories.Api.Photos;

public sealed class PhotoRenditionWakeup : IDisposable
{
    private readonly SemaphoreSlim _signal = new(0, PhotoRenditionWorker.WORKERS);
    private readonly Lock _lock = new();

    public void Notify()
    {
        lock (_lock)
        {
            var available = PhotoRenditionWorker.WORKERS - _signal.CurrentCount;
            if (available > 0)
            {
                _signal.Release(available);
            }
        }
    }

    public Task<bool> WaitAsync(TimeSpan timeout, CancellationToken cancellationToken)
    {
        return _signal.WaitAsync(timeout, cancellationToken);
    }

    public void Dispose()
    {
        _signal.Dispose();
    }
}
