using System.Diagnostics;
using FamilyMemories.Application.Photos;
using FamilyMemories.Domain.Photos;
using FamilyMemories.Infrastructure.Photos;
using FamilyMemories.IntegrationTests.Infrastructure;
using ImageMagick;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// The metadata of a photo is bounded on every read (SPEC-005 NFR-503, AT-514; plan §6).
/// </summary>
public sealed class PhotoMetadataTests : IDisposable
{
    private const int MEGABYTE = 1024 * 1024;

    private readonly TestPhotos _photos = TestPhotos.Instance;
    private readonly TemporaryFolder _folder = new();
    private readonly MagickPhotoRenderer _renderer = new();

    public void Dispose()
    {
        _folder.Dispose();
    }

    [Theory]
    [InlineData("zTXt", "key\0\0")]
    [InlineData("iTXt", "key\0\u0001\0en\0key\0")]
    [InlineData("iCCP", "profile\0\0")]
    public void Png_WithCompressedMetadataThatExpandsTooFar_IsRefused(string type, string start)
    {
        // Once in a single chunk, and once in many small ones
        AssertRefused(_photos.CreatePngWith((type, _photos.Compress(start, 9 * MEGABYTE))), PhotoFormat.Png);
        AssertRefused(
            _photos.CreatePngWith(Enumerable.Repeat((type, _photos.Compress(start, MEGABYTE)), 9)), PhotoFormat.Png);
    }

    [Fact]
    public void Png_WithTooManyChunksOfMetadata_IsRefused()
    {
        AssertRefused(
            _photos.CreatePngWith(Enumerable.Repeat(("tEXt", "k\0x"u8.ToArray()), 1001)), PhotoFormat.Png);
    }

    [Fact]
    public void Png_WithMetadataBelowTheLimits_IsRendered()
    {
        AssertRendered(
            _photos.CreatePngWith(
                Enumerable.Repeat(("tEXt", "k\0x"u8.ToArray()), 900)
                    .Append(("zTXt", _photos.Compress("key\0\0", 7 * MEGABYTE)))),
            PhotoFormat.Png);
    }

    [Fact]
    public void Png_WithDamagedCompressedMetadata_DoesNotStopTheReading()
    {
        AssertRendered(_photos.CreatePngWith(("zTXt", "key\0\0not compressed"u8.ToArray())), PhotoFormat.Png);
        AssertRendered(_photos.CreatePngWith(("zTXt", "no end"u8.ToArray())), PhotoFormat.Png);
    }

    [Fact]
    public void Jpeg_WithTooManyComments_IsRefused()
    {
        AssertRefused(_photos.CreateJpegWithComments(1001), PhotoFormat.Jpeg);
        AssertRendered(_photos.CreateJpegWithComments(900), PhotoFormat.Jpeg);
    }

    [Fact]
    public void Heic_WithMetadataLongerThanTheFile_IsRefused()
    {
        // The decoder would refuse it too, but only after it has put the repeated bytes together in memory
        var path = Write(_photos.CreateHeicWithRepeatedMetadata(100_000, repeats: 30));
        var refusal = Assert.Throws<UnreadablePhotoException>(() => _renderer.ReadSize(path, PhotoFormat.Heic));
        Assert.Contains("longer than the file", refusal.Reason, StringComparison.Ordinal);
        Assert.Throws<UnreadablePhotoException>(() => _renderer.Render(path, PhotoFormat.Heic));
        AssertRendered(_photos.CreateHeicWithRepeatedMetadata(100_000, repeats: 1), PhotoFormat.Heic);
    }

    [Fact]
    public void Heic_WithAColourProfileThatIsTooLong_IsRefused()
    {
        // The decoder reads the whole profile at upload and at every try, which takes seconds (issue #138, R2)
        var path = Write(_photos.CreateHeicWithColourProfile(9 * MEGABYTE));
        var refusal = Assert.Throws<UnreadablePhotoException>(() => _renderer.ReadSize(path, PhotoFormat.Heic));
        Assert.Contains("colour profile", refusal.Reason, StringComparison.Ordinal);
        Assert.Throws<UnreadablePhotoException>(() => _renderer.Render(path, PhotoFormat.Heic));
    }

    [Fact]
    public void Heic_WithAnOrdinaryColourProfile_IsRendered()
    {
        AssertRendered(_photos.CreateHeicWithColourProfile(600 * 1024), PhotoFormat.Heic);
    }

    [Theory]
    [InlineData(PhotoFormat.Jpeg)]
    [InlineData(PhotoFormat.Png)]
    public void OrdinaryPhoto_KeepsItsOrientationAndColours(PhotoFormat format)
    {
        using var image = new MagickImage(MagickColors.Orange, 80, 60);
        Assert.True(image.TransformColorSpace(ColorProfiles.SRGB, ColorProfiles.AdobeRGB1998));
        var exif = new ExifProfile();
        exif.SetValue(ExifTag.Orientation, (ushort)6);
        exif.SetValue(ExifTag.Make, "Invented Camera");
        image.SetProfile(exif);
        image.Orientation = Orientation.RightTop;
        image.Comment = "Invented comment";
        var photo = image.ToByteArray(format == PhotoFormat.Jpeg ? MagickFormat.Jpeg : MagickFormat.Png);

        var result = _renderer.Render(Write(photo), format);

        Assert.Equal((60, 80), (result.OriginalWidth, result.OriginalHeight));
        using var webp = new MagickImage(result.Large.Content.Span);
        using var pixels = webp.GetPixels();
        Assert.True(pixels.GetPixel(30, 40).ToColor()!.FuzzyEquals(MagickColors.Orange, new Percentage(5)));
    }

    /// <summary>
    /// The check itself reads the whole file, so it must stay quick for the largest one.
    /// </summary>
    [Fact]
    public void Jpeg_OfTheLargestSize_IsReadQuickly()
    {
        var noise = new byte[PhotoLimits.MAX_BYTES];
        Random.Shared.NextBytes(noise);
        noise.AsSpan().Replace((byte)0xFF, (byte)0);
        var photo = _photos.CreateJpeg();

        // In front of the marker that ends the image
        photo.AsSpan(..^2).CopyTo(noise);
        var path = Write(noise);
        var elapsed = Stopwatch.StartNew();

        _renderer.ReadSize(path, PhotoFormat.Jpeg);

        Assert.True(elapsed.Elapsed < TimeSpan.FromSeconds(5), $"It took {elapsed.Elapsed}.");
    }

    private void AssertRefused(byte[] photo, PhotoFormat format)
    {
        var path = Write(photo);
        Assert.Throws<UnreadablePhotoException>(() => _renderer.ReadSize(path, format));
        Assert.Throws<UnreadablePhotoException>(() => _renderer.Render(path, format));
    }

    private void AssertRendered(byte[] photo, PhotoFormat format)
    {
        Assert.False(_renderer.Render(Write(photo), format).Large.Content.IsEmpty);
    }

    private string Write(byte[] bytes)
    {
        var path = Path.Combine(_folder.FolderPath, Guid.NewGuid().ToString());
        File.WriteAllBytes(path, bytes);
        return path;
    }
}
