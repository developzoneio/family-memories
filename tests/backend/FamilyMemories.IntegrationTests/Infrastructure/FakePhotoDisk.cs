using FamilyMemories.Application.Photos;

namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// A photo disk whose free space the test decides, so that no test fills a real disk (SPEC-005 plan §9).
/// </summary>
public sealed class FakePhotoDisk(long freeBytes) : IPhotoDisk
{
    private long _freeBytes = freeBytes;

    public long FreeBytes
    {
        get => Interlocked.Read(ref _freeBytes);
        set => Interlocked.Exchange(ref _freeBytes, value);
    }

    public long GetFreeBytes()
    {
        return FreeBytes;
    }
}
