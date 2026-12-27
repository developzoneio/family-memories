using System.Globalization;
using FamilyMemories.Application.Posts;

namespace FamilyMemories.UnitTests.Posts;

/// <summary>
/// Where the timeline continues (SPEC-007 plan DEC-704, DEC-706).
/// </summary>
public sealed class TimelineCursorTests
{
    private static readonly Guid _id = Guid.Parse("0193f2a1-7c00-7abc-8def-0123456789ab");

    [Theory]
    [InlineData(2025, 2, 10)]
    [InlineData(2024, 2, 29)]
    [InlineData(2023, 12, 31)]
    [InlineData(1, 1, 1)]
    [InlineData(9999, 12, 31)]
    public void ToString_ThenTryParse_GivesTheSameCursor(int year, int month, int day)
    {
        var cursor = new TimelineCursor(new DateOnly(year, month, day), _id);

        Assert.True(TimelineCursor.TryParse(cursor.ToString(), out var parsed));
        Assert.Equal(cursor, parsed);
    }

    [Theory]
    [InlineData(2025, 2, 10, "2025-02-10_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData(1, 1, 1, "0001-01-01_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData(9999, 12, 31, "9999-12-31_0193f2a1-7c00-7abc-8def-0123456789ab")]
    public void ToString_HoldsTheDateAndTheIdInTheSameWritingEverywhere(int year, int month, int day, string text)
    {
        var cursor = new TimelineCursor(new DateOnly(year, month, day), _id);

        Assert.Equal(text, cursor.ToString());
    }

    [Fact]
    public void ToString_UnderAnotherCulture_IsUnchanged()
    {
        var before = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("ar-SA");

            Assert.Equal(
                "2025-02-10_0193f2a1-7c00-7abc-8def-0123456789ab",
                new TimelineCursor(new DateOnly(2025, 2, 10), _id).ToString());
        }
        finally
        {
            CultureInfo.CurrentCulture = before;
        }
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("nonsense")]
    [InlineData("2025-02-10")]
    [InlineData("2025-02-10_")]
    [InlineData("2025-02-10_not-an-id")]
    [InlineData("_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("2025-02-30_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("2025-13-10_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("2023-02-29_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("2025-2-10_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("2025-02-1_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("20250210_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("0000-01-01_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData(" 2025-02-10_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("2025-02-10 _0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("2025-02-10_ 0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("2025-02-10_0193f2a17c007abc8def0123456789ab")]
    [InlineData("2025-02-10_{0193f2a1-7c00-7abc-8def-0123456789ab}")]
    [InlineData("2025-02-10_0193f2a1-7c00-7abc-8def-0123456789ab_1")]
    [InlineData("1893481200000000_0193f2a1-7c00-7abc-8def-0123456789ab")]
    public void TryParse_SomethingElse_IsRefused(string? value)
    {
        Assert.False(TimelineCursor.TryParse(value, out var cursor));
        Assert.Null(cursor);
    }
}
