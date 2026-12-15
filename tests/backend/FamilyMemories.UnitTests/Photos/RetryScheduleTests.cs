using FamilyMemories.Domain.Photos;

namespace FamilyMemories.UnitTests.Photos;

/// <summary>
/// Three tries: at once, and 1 and 10 minutes after the first (SPEC-005 plan DEC-505).
/// </summary>
public sealed class RetryScheduleTests
{
    private readonly RetrySchedule _schedule = new();

    [Fact]
    public void GetDelayAfter_TriesAtZeroOneAndTenMinutes()
    {
        var secondTry = _schedule.GetDelayAfter(1);
        var thirdTry = secondTry + _schedule.GetDelayAfter(2);

        Assert.Equal(TimeSpan.FromMinutes(1), secondTry);
        Assert.Equal(TimeSpan.FromMinutes(10), thirdTry);
    }

    [Theory]
    [InlineData(3)]
    [InlineData(4)]
    public void GetDelayAfter_TheThirdTry_GivesUp(int failedAttempts)
    {
        Assert.Null(_schedule.GetDelayAfter(failedAttempts));
    }
}
