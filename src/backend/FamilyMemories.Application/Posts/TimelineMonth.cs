using System.Diagnostics.CodeAnalysis;
using System.Globalization;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// A month of the timeline, written <c>2025-02</c> (SPEC-007 plan §5, DEC-706).
/// </summary>
public sealed record TimelineMonth(int Year, int Month)
{
    private const char SEPARATOR = '-';
    private const int YEAR_DIGITS = 4;
    private const int MONTH_DIGITS = 2;

    /// <summary>
    /// The last day of the month, the newest day that the timeline starts at. A day, and not the first day of the next
    /// month, so that December 9999 needs no month after it.
    /// </summary>
    public DateOnly LastDay => new(Year, Month, DateTime.DaysInMonth(Year, Month));

    /// <summary>
    /// Reads a month that <see cref="ToString"/> wrote. ASP.NET uses it to read <c>?month=</c>, and answers 400 to
    /// anything else.
    /// </summary>
    public static bool TryParse(string? value, [NotNullWhen(true)] out TimelineMonth? month)
    {
        month = null;
        if (value is not { Length: YEAR_DIGITS + 1 + MONTH_DIGITS } || value[YEAR_DIGITS] != SEPARATOR)
        {
            return false;
        }

        // Only the digits 0 to 9, without a sign or spaces
        var digits = value.Remove(YEAR_DIGITS, 1);
        if (digits.All(char.IsAsciiDigit) == false)
        {
            return false;
        }

        var year = int.Parse(digits.AsSpan(0, YEAR_DIGITS), NumberStyles.None, CultureInfo.InvariantCulture);
        var number = int.Parse(digits.AsSpan(YEAR_DIGITS), NumberStyles.None, CultureInfo.InvariantCulture);
        if (year is < 1 or > 9999 || number is < 1 or > 12)
        {
            return false;
        }

        month = new TimelineMonth(year, number);
        return true;
    }

    public override string ToString()
    {
        return string.Create(CultureInfo.InvariantCulture, $"{Year:D4}{SEPARATOR}{Month:D2}");
    }
}
