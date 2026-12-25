using System.Diagnostics.CodeAnalysis;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// A month of the timeline, written <c>2025-02</c> (SPEC-007 plan §5, DEC-706).
/// </summary>
public sealed record TimelineMonth(int Year, int Month)
{
    /// <summary>
    /// The last day of the month, the newest day that the timeline starts at.
    /// </summary>
    public DateOnly LastDay => default;

    /// <summary>
    /// Reads a month that <see cref="ToString"/> wrote. ASP.NET uses it to read <c>?month=</c>, and answers 400 to
    /// anything else.
    /// </summary>
    public static bool TryParse(string? value, [NotNullWhen(true)] out TimelineMonth? month)
    {
        month = null;
        return false;
    }

    public override string ToString()
    {
        return string.Empty;
    }
}
