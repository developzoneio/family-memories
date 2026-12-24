using System.Globalization;
using FamilyMemories.Domain.Photos;

namespace FamilyMemories.UnitTests.Photos;

/// <summary>
/// The files of a photo are found from its ID, its time in UTC and its format only (SPEC-005 plan §4).
/// </summary>
public sealed class PhotoPathsTests
{
    private const string ID = "0198c0de-0000-7000-8000-00000000abcd";

    private static readonly Guid _id = Guid.Parse(ID);
    private static readonly DateTimeOffset _createdAt = new(2030, 3, 9, 8, 0, 0, TimeSpan.Zero);

    private readonly PhotoPaths _paths = new();

    [Fact]
    public void GetIncoming()
    {
        Assert.Equal($"incoming/{ID}", _paths.GetIncoming(_id));
    }

    [Theory]
    [InlineData(PhotoFormat.Jpeg, "jpg")]
    [InlineData(PhotoFormat.Png, "png")]
    [InlineData(PhotoFormat.Heic, "heic")]
    public void GetOriginal(PhotoFormat format, string extension)
    {
        Assert.Equal($"originals/2030/03/{ID}.{extension}", _paths.GetOriginal(_id, _createdAt, format));
    }

    [Fact]
    public void GetRenditions()
    {
        Assert.Equal($"renditions/2030/03/{ID}-s.webp", _paths.GetSmallRendition(_id, _createdAt));
        Assert.Equal($"renditions/2030/03/{ID}-m.webp", _paths.GetMediumRendition(_id, _createdAt));
        Assert.Equal($"renditions/2030/03/{ID}-l.webp", _paths.GetLargeRendition(_id, _createdAt));
    }

    [Fact]
    public void GetOriginal_AroundNewYear_UsesTheMonthInUtc()
    {
        // Still 31 December in UTC
        var inVietnam = new DateTimeOffset(2031, 1, 1, 6, 59, 59, TimeSpan.FromHours(7));

        Assert.StartsWith(
            "originals/2030/12/", _paths.GetOriginal(_id, inVietnam, PhotoFormat.Jpeg), StringComparison.Ordinal);
        Assert.StartsWith(
            "originals/2031/01/",
            _paths.GetOriginal(_id, inVietnam.AddSeconds(1), PhotoFormat.Jpeg),
            StringComparison.Ordinal);
    }

    [Theory]
    // Their calendars count other years
    [InlineData("th-TH")]
    [InlineData("ar-SA")]
    [InlineData("fa-IR")]
    public void GetPaths_InAnotherCulture_AreTheSame(string culture)
    {
        var previous = CultureInfo.CurrentCulture;
        CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo(culture);
        try
        {
            Assert.Equal($"originals/2030/03/{ID}.jpg", _paths.GetOriginal(_id, _createdAt, PhotoFormat.Jpeg));
            Assert.Equal($"renditions/2030/03/{ID}-s.webp", _paths.GetSmallRendition(_id, _createdAt));
        }
        finally
        {
            CultureInfo.CurrentCulture = previous;
        }
    }
}
