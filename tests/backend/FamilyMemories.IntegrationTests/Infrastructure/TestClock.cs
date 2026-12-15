namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// A clock that moves only when a test moves it.
/// </summary>
public sealed class TestClock : TimeProvider
{
    private DateTimeOffset _now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    public TestClock()
    {
    }

    public TestClock(DateTimeOffset now)
    {
        _now = now;
    }

    public void Advance(TimeSpan time)
    {
        _now += time;
    }

    public override DateTimeOffset GetUtcNow()
    {
        return _now;
    }
}
