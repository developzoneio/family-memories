using FamilyMemories.Application.Posts;

namespace FamilyMemories.UnitTests.Posts;

/// <summary>
/// Where a list of posts continues (SPEC-007 plan DEC-704).
/// </summary>
public sealed class PostCursorTests
{
    private static readonly Guid _id = Guid.Parse("0193f2a1-7c00-7abc-8def-0123456789ab");

    [Fact]
    public void ToString_ThenTryParse_GivesTheSameCursor()
    {
        // PostgreSQL keeps microseconds, so a cursor needs no more
        var cursor = new PostCursor(new DateTimeOffset(2030, 1, 1, 7, 0, 0, TimeSpan.Zero).AddTicks(1_234_560), _id);

        Assert.True(PostCursor.TryParse(cursor.ToString(), out var parsed));
        Assert.Equal(cursor, parsed);
    }

    [Fact]
    public void ToString_HoldsTheMicrosecondsAndTheId()
    {
        var cursor = new PostCursor(DateTimeOffset.UnixEpoch.AddTicks(10), _id);

        Assert.Equal($"1_{_id}", cursor.ToString());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("nonsense")]
    [InlineData("1893481200000000")]
    [InlineData("1893481200000000_")]
    [InlineData("1893481200000000_not-an-id")]
    [InlineData("_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("1.5_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("99999999999999999999_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("999999999999999999_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("1_0193f2a1-7c00-7abc-8def-0123456789ab_1")]
    public void TryParse_SomethingElse_IsRefused(string? value)
    {
        Assert.False(PostCursor.TryParse(value, out var cursor));
        Assert.Null(cursor);
    }
}
