using System.Diagnostics.CodeAnalysis;
using System.Globalization;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// Where a list of posts continues: after this post, by its time of posting and its ID (SPEC-007 plan DEC-704).
/// </summary>
/// <param name="CreatedAt">In whole microseconds, as PostgreSQL keeps it.</param>
public sealed record PostCursor(DateTimeOffset CreatedAt, Guid Id)
{
    private const char SEPARATOR = '_';
    private const long TICKS_PER_MICROSECOND = TimeSpan.TicksPerMicrosecond;

    private static readonly long _maxMicroseconds =
        (DateTimeOffset.MaxValue - DateTimeOffset.UnixEpoch).Ticks / TICKS_PER_MICROSECOND;

    /// <summary>
    /// Reads a cursor that <see cref="ToString"/> wrote. ASP.NET uses it to read <c>?after=</c>, and answers 400 to
    /// anything else.
    /// </summary>
    public static bool TryParse(string? value, [NotNullWhen(true)] out PostCursor? cursor)
    {
        cursor = null;
        var parts = value?.Split(SEPARATOR);
        if (parts is not { Length: 2 })
        {
            return false;
        }

        if (long.TryParse(parts[0], NumberStyles.None, CultureInfo.InvariantCulture, out var microseconds) == false
            || microseconds > _maxMicroseconds
            || Guid.TryParseExact(parts[1], "D", out var id) == false)
        {
            return false;
        }

        cursor = new PostCursor(DateTimeOffset.UnixEpoch.AddTicks(microseconds * TICKS_PER_MICROSECOND), id);
        return true;
    }

    public override string ToString()
    {
        var microseconds = (CreatedAt - DateTimeOffset.UnixEpoch).Ticks / TICKS_PER_MICROSECOND;
        return string.Create(CultureInfo.InvariantCulture, $"{microseconds}{SEPARATOR}{Id:D}");
    }
}
