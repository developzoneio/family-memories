using System.Diagnostics.CodeAnalysis;
using System.Globalization;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// Where the timeline continues: after this post, by its date and its ID (SPEC-007 plan DEC-704, DEC-706). Written
/// <c>2025-02-10_</c> and the ID.
/// </summary>
public sealed record TimelineCursor(DateOnly Date, Guid Id)
{
    private const char SEPARATOR = '_';
    private const string DATE_FORMAT = "yyyy-MM-dd";
    private const int ID_LENGTH = 36;

    /// <summary>
    /// Reads a cursor that <see cref="ToString"/> wrote. ASP.NET uses it to read <c>?after=</c>, and answers 400 to
    /// anything else.
    /// </summary>
    public static bool TryParse(string? value, [NotNullWhen(true)] out TimelineCursor? cursor)
    {
        cursor = null;
        var parts = value?.Split(SEPARATOR);
        if (parts is not { Length: 2 })
        {
            return false;
        }

        // The length of the ID is checked too, because parsing alone ignores spaces around it
        if (DateOnly.TryParseExact(
                parts[0], DATE_FORMAT, CultureInfo.InvariantCulture, DateTimeStyles.None, out var date) == false
            || parts[1].Length != ID_LENGTH
            || Guid.TryParseExact(parts[1], "D", out var id) == false)
        {
            return false;
        }

        cursor = new TimelineCursor(date, id);
        return true;
    }

    public override string ToString()
    {
        var date = Date.ToString(DATE_FORMAT, CultureInfo.InvariantCulture);
        return $"{date}{SEPARATOR}{Id:D}";
    }
}
