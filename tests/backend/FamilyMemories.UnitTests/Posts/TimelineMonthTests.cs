using System.Globalization;
using FamilyMemories.Application.Posts;

namespace FamilyMemories.UnitTests.Posts;

/// <summary>
/// A month of the timeline (SPEC-007 plan §5, DEC-706).
/// </summary>
public sealed class TimelineMonthTests
{
    [Theory]
    [InlineData(2025, 2)]
    [InlineData(2025, 12)]
    [InlineData(2024, 2)]
    [InlineData(1, 1)]
    [InlineData(9999, 12)]
    public void ToString_ThenTryParse_GivesTheSameMonth(int year, int month)
    {
        var value = new TimelineMonth(year, month);

        Assert.True(TimelineMonth.TryParse(value.ToString(), out var parsed));
        Assert.Equal(value, parsed);
    }

    [Theory]
    [InlineData(2025, 2, "2025-02")]
    [InlineData(2025, 12, "2025-12")]
    [InlineData(1, 1, "0001-01")]
    [InlineData(9999, 12, "9999-12")]
    public void ToString_HoldsFourDigitsOfTheYearAndTwoOfTheMonth(int year, int month, string text)
    {
        Assert.Equal(text, new TimelineMonth(year, month).ToString());
    }

    [Fact]
    public void ToString_UnderAnotherCulture_IsUnchanged()
    {
        var before = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("ar-SA");

            Assert.Equal("2025-02", new TimelineMonth(2025, 2).ToString());
        }
        finally
        {
            CultureInfo.CurrentCulture = before;
        }
    }

    [Theory]
    [InlineData(2025, 1, 31)]
    [InlineData(2025, 2, 28)]
    [InlineData(2024, 2, 29)]
    [InlineData(2100, 2, 28)]
    [InlineData(2000, 2, 29)]
    [InlineData(2025, 4, 30)]
    [InlineData(2025, 12, 31)]
    [InlineData(1, 1, 31)]
    [InlineData(9999, 12, 31)]
    public void LastDay_IsTheLastDayOfTheMonth(int year, int month, int day)
    {
        Assert.Equal(new DateOnly(year, month, day), new TimelineMonth(year, month).LastDay);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("nonsense")]
    [InlineData("2025-2")]
    [InlineData("2025-13")]
    [InlineData("2025-00")]
    [InlineData("202502")]
    [InlineData("2025-02-01")]
    [InlineData("25-02")]
    [InlineData("0000-01")]
    [InlineData(" 2025-02")]
    [InlineData("2025-02 ")]
    [InlineData("-025-02")]
    [InlineData("+025-02")]
    [InlineData("2025_02")]
    [InlineData("2025/02")]
    [InlineData("２０２５-02")]
    [InlineData("2025-٠٢")]
    public void TryParse_SomethingElse_IsRefused(string? value)
    {
        Assert.False(TimelineMonth.TryParse(value, out var month));
        Assert.Null(month);
    }
}
