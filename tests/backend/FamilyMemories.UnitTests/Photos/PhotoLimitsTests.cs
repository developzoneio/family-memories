using FamilyMemories.Domain.Photos;

namespace FamilyMemories.UnitTests.Photos;

/// <summary>
/// Each limit itself is allowed, and one more is not (SPEC-005 plan DEC-509).
/// </summary>
public sealed class PhotoLimitsTests
{
    private readonly PhotoLimits _limits = new();

    [Theory]
    [InlineData(0, false)]
    [InlineData(1, true)]
    [InlineData(26_214_400, true)]
    [InlineData(26_214_401, false)]
    [InlineData(long.MaxValue, false)]
    public void IsFileSizeAllowed(long bytes, bool expected)
    {
        Assert.Equal(expected, _limits.IsFileSizeAllowed(bytes));
    }

    [Theory]
    [InlineData(1, 1, true)]
    // An iPhone's largest photo and a wide panorama
    [InlineData(8_064, 6_048, true)]
    [InlineData(16_000, 4_000, true)]
    // Exactly 100 megapixels, and one column more
    [InlineData(10_000, 10_000, true)]
    [InlineData(10_001, 10_000, false)]
    [InlineData(20_000, 5_000, true)]
    [InlineData(5_000, 20_000, true)]
    [InlineData(20_001, 1, false)]
    [InlineData(1, 20_001, false)]
    [InlineData(0, 100, false)]
    [InlineData(100, 0, false)]
    // Larger than a number of 32 or 64 bits holds once multiplied
    [InlineData(100_000, 100_000, false)]
    [InlineData(uint.MaxValue, uint.MaxValue, false)]
    [InlineData(long.MaxValue, long.MaxValue, false)]
    public void IsImageSizeAllowed(long width, long height, bool expected)
    {
        Assert.Equal(expected, _limits.IsImageSizeAllowed(width, height));
    }
}
