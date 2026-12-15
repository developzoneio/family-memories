namespace FamilyMemories.Domain.Photos;

/// <summary>
/// When making the renditions is tried again: 1 and 10 minutes after the first try (SPEC-005 plan DEC-505).
/// </summary>
public sealed class RetrySchedule
{
    private static readonly TimeSpan _delayAfterFirst = TimeSpan.FromMinutes(1);
    private static readonly TimeSpan _delayAfterSecond = TimeSpan.FromMinutes(9);

    /// <param name="failedAttempts">How many tries have failed, including the last one.</param>
    /// <returns>How long to wait after the last try, or <c>null</c> to give up.</returns>
    public TimeSpan? GetDelayAfter(int failedAttempts)
    {
        return failedAttempts switch
        {
            1 => _delayAfterFirst,
            2 => _delayAfterSecond,
            _ => null,
        };
    }
}
