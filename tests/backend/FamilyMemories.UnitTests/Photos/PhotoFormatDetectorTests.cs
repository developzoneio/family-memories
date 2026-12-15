using System.Buffers.Binary;
using System.Text;
using FamilyMemories.Domain.Photos;

namespace FamilyMemories.UnitTests.Photos;

/// <summary>
/// A photo is recognized by its content (SPEC-005 FR-502, NFR-503).
/// </summary>
public sealed class PhotoFormatDetectorTests
{
    private static readonly byte[] _png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

    private readonly PhotoFormatDetector _detector = new();

    [Theory]
    [InlineData(0xE0)]
    [InlineData(0xE1)]
    [InlineData(0xDB)]
    public void Detect_Jpeg(byte firstSegment)
    {
        Assert.Equal(PhotoFormat.Jpeg, _detector.Detect([0xFF, 0xD8, 0xFF, firstSegment, 0, 16]));
    }

    [Fact]
    public void Detect_Png()
    {
        Assert.Equal(PhotoFormat.Png, _detector.Detect([.. _png, 0, 0, 0, 13]));
    }

    [Theory]
    // As written by an iPhone 15
    [InlineData("heic", "mif1", "MiHB", "MiHE", "MiPr", "miaf", "heic", "tmap")]
    [InlineData("heic", "mif1", "heic")]
    [InlineData("heic")]
    // 10 bits per colour
    [InlineData("heix", "mif1", "heix")]
    // HEIC is only named as compatible
    [InlineData("mif1", "miaf", "heic")]
    [InlineData("mif1", "heix")]
    public void Detect_Heic(string mainBrand, params string[] compatibleBrands)
    {
        Assert.Equal(PhotoFormat.Heic, _detector.Detect(CreateFileType(mainBrand, compatibleBrands)));
    }

    [Theory]
    // AVIF
    [InlineData("avif", "mif1", "miaf")]
    [InlineData("mif1", "avif", "miaf")]
    [InlineData("avif", "mif1", "heic")]
    // Image sequences
    [InlineData("hevc", "msf1", "hevc")]
    [InlineData("msf1", "hevc", "heic")]
    // Video
    [InlineData("isom", "iso2", "mp41")]
    [InlineData("qt  ")]
    [InlineData("HEIC")]
    public void Detect_AnotherFileOfTheSameFamily_IsRefused(string mainBrand, params string[] compatibleBrands)
    {
        Assert.Null(_detector.Detect(CreateFileType(mainBrand, compatibleBrands)));
    }

    [Theory]
    [InlineData("")]
    [InlineData("not a photo, whatever its name says")]
    [InlineData("GIF89a")]
    [InlineData("RIFF\0\0\0\0WEBPVP8 ")]
    [InlineData("%PDF-1.7")]
    [InlineData("<svg xmlns=\"http://www.w3.org/2000/svg\"/>")]
    [InlineData("II*\0")]
    public void Detect_AnotherFile_IsRefused(string content)
    {
        Assert.Null(_detector.Detect(Encoding.Latin1.GetBytes(content)));
    }

    [Fact]
    public void Detect_AHeaderThatIsCutOff_IsRefused()
    {
        var heic = CreateFileType("heic", "mif1", "heic");

        Assert.Null(_detector.Detect([0xFF, 0xD8]));
        Assert.Null(_detector.Detect(_png.AsSpan(..^1)));
        for (var length = 0; length < heic.Length; length++)
        {
            Assert.Null(_detector.Detect(heic.AsSpan(..length)));
        }
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(8)]
    [InlineData(12)]
    [InlineData(18)]
    [InlineData(1000)]
    [InlineData(uint.MaxValue)]
    public void Detect_AHeicHeaderWithAWrongLength_IsRefused(uint length)
    {
        var header = CreateFileType("heic", "mif1", "heic");
        BinaryPrimitives.WriteUInt32BigEndian(header, length);

        Assert.Null(_detector.Detect(header));
    }

    [Fact]
    public void Detect_ABrandAfterTheHeader_DoesNotCount()
    {
        Assert.Null(_detector.Detect([.. CreateFileType("mif1", "miaf"), .. Encoding.Latin1.GetBytes("heic")]));
    }

    /// <summary>
    /// The first box of a HEIC, AVIF or MP4 file: its length, "ftyp", the main brand, a version, compatible brands.
    /// </summary>
    private static byte[] CreateFileType(string mainBrand, params string[] compatibleBrands)
    {
        var text = $"\0\0\0\0ftyp{mainBrand}\0\0\0\0{string.Concat(compatibleBrands)}";
        var box = Encoding.Latin1.GetBytes(text);
        BinaryPrimitives.WriteUInt32BigEndian(box, (uint)box.Length);
        return box;
    }
}
