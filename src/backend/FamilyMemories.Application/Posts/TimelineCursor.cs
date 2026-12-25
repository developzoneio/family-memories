using System.Diagnostics.CodeAnalysis;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// Where the timeline continues: after this post, by its date and its ID (SPEC-007 plan DEC-704, DEC-706).
/// </summary>
public sealed record TimelineCursor(DateOnly Date, Guid Id)
{
    /// <summary>
    /// Reads a cursor that <see cref="ToString"/> wrote. ASP.NET uses it to read <c>?after=</c>, and answers 400 to
    /// anything else.
    /// </summary>
    public static bool TryParse(string? value, [NotNullWhen(true)] out TimelineCursor? cursor)
    {
        cursor = null;
        return false;
    }

    public override string ToString()
    {
        return string.Empty;
    }
}
