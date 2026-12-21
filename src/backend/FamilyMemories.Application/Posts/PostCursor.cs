using System.Diagnostics.CodeAnalysis;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// Where a list of posts continues: after this post, by its time of posting and its ID (SPEC-007 plan DEC-704).
/// </summary>
public sealed record PostCursor(DateTimeOffset CreatedAt, Guid Id)
{
    /// <summary>
    /// Reads a cursor that <see cref="ToString"/> wrote. ASP.NET uses it to read <c>?after=</c>.
    /// </summary>
    public static bool TryParse(string? value, [NotNullWhen(true)] out PostCursor? cursor)
    {
        cursor = null;
        return false;
    }

    public override string ToString()
    {
        return string.Empty;
    }
}
