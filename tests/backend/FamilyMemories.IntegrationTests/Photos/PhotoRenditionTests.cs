using FamilyMemories.Application.Photos;
using FamilyMemories.Domain.Photos;
using FamilyMemories.Infrastructure.Photos;
using FamilyMemories.IntegrationTests.Infrastructure;
using ImageMagick;

namespace FamilyMemories.IntegrationTests.Photos;

public sealed class PhotoRenditionTests : IDisposable
{
    private static readonly MagickColor[] _corners =
        [MagickColors.Red, MagickColors.Lime, MagickColors.Blue, MagickColors.White];

    private readonly TemporaryFolder _folder = new();
    private readonly MagickPhotoRenderer _renderer = new();

    public void Dispose()
    {
        _folder.Dispose();
    }

    [Theory]
    [InlineData(2500, 1600, 2048, 1311, 1280, 819, 400, 256)]
    [InlineData(800, 600, 800, 600, 800, 600, 400, 300)]
    [InlineData(240, 320, 240, 320, 240, 320, 240, 320)]
    [InlineData(16000, 4000, 2048, 512, 1280, 320, 400, 100)]
    public void Render_LimitsEachLongEdgeWithoutEnlarging(
        uint width, uint height, int largeWidth, int largeHeight, int mediumWidth, int mediumHeight,
        int smallWidth, int smallHeight)
    {
        using var image = new MagickImage(MagickColors.Orange, width, height);
        var result = Render(image.ToByteArray(MagickFormat.Jpeg), PhotoFormat.Jpeg);

        Assert.Equal(((int)width, (int)height), (result.OriginalWidth, result.OriginalHeight));
        AssertSize(result.Large, largeWidth, largeHeight);
        AssertSize(result.Medium, mediumWidth, mediumHeight);
        AssertSize(result.Small, smallWidth, smallHeight);
    }

    [Theory]
    [InlineData(1, 0, 1, 2, 3)]
    [InlineData(2, 1, 0, 3, 2)]
    [InlineData(3, 3, 2, 1, 0)]
    [InlineData(4, 2, 3, 0, 1)]
    [InlineData(5, 0, 2, 1, 3)]
    [InlineData(6, 2, 0, 3, 1)]
    [InlineData(7, 3, 1, 2, 0)]
    [InlineData(8, 1, 3, 0, 2)]
    public void Render_MovesAllFourCornersToTheirUprightPositions(
        int orientation, int topLeft, int topRight, int bottomLeft, int bottomRight)
    {
        using var image = new MagickImage(_corners[0], 96, 64);
        for (var index = 1; index < _corners.Length; index++)
        {
            using var quadrant = new MagickImage(_corners[index], 48, 32);
            image.Composite(quadrant, index % 2 * 48, index / 2 * 32, CompositeOperator.Copy);
        }

        var result = Render(JpegWithOrientation(image, (ushort)orientation), PhotoFormat.Jpeg);

        var (width, height) = orientation >= 5 ? (64, 96) : (96, 64);
        Assert.Equal((width, height), (result.OriginalWidth, result.OriginalHeight));
        foreach (var rendition in new[] { result.Large, result.Medium, result.Small })
        {
            AssertSize(rendition, width, height);
            using var webp = new MagickImage(rendition.Content.Span);
            AssertColor(webp, 12, 12, _corners[topLeft]);
            AssertColor(webp, width - 13, 12, _corners[topRight]);
            AssertColor(webp, 12, height - 13, _corners[bottomLeft]);
            AssertColor(webp, width - 13, height - 13, _corners[bottomRight]);
        }
    }

    [Fact]
    public void Render_RemovesCameraLocationProfileAndComment()
    {
        using var image = new MagickImage(MagickColors.Orange, 800, 600);
        var exif = new ExifProfile();
        exif.SetValue(ExifTag.Make, "Invented Camera");
        exif.SetValue(ExifTag.GPSLatitudeRef, "N");
        exif.SetValue(ExifTag.GPSLatitude, [new Rational(12), new Rational(34), new Rational(56)]);
        image.SetProfile(exif);
        image.SetProfile(ColorProfiles.SRGB);
        image.Comment = "Invented private comment";
        var jpeg = image.ToByteArray(MagickFormat.Jpeg);
        using var source = new MagickImage(jpeg);
        Assert.Contains(source.GetExifProfile()!.Values, value => value.Tag == ExifTag.GPSLatitude);
        Assert.Contains(source.GetExifProfile()!.Values, value => value.Tag == ExifTag.Make);

        var result = Render(jpeg, PhotoFormat.Jpeg);

        foreach (var rendition in new[] { result.Large, result.Medium, result.Small })
        {
            using var webp = new MagickImage(rendition.Content.Span);
            Assert.Empty(webp.ProfileNames);
            Assert.True(string.IsNullOrEmpty(webp.Comment));
        }
    }

    [Theory]
    [InlineData("profiled RGB", PhotoFormat.Png, "#e05032")]
    [InlineData("profiled CMYK", PhotoFormat.Jpeg, "#b9694c")]
    [InlineData("unprofiled CMYK", PhotoFormat.Jpeg, "#e05032")]
    [InlineData("greyscale", PhotoFormat.Png, "#777777")]
    [InlineData("transparent", PhotoFormat.Png, "#e0503280")]
    public void Render_ConvertsColorsAndKeepsAlpha(string input, PhotoFormat format, string color)
    {
        var expected = new MagickColor(color);
        using var image = new MagickImage(expected, 800, 600);
        switch (input)
        {
            case "profiled RGB":
                Assert.True(image.TransformColorSpace(ColorProfiles.SRGB, ColorProfiles.AdobeRGB1998));
                using (var pixels = image.GetPixels())
                {
                    Assert.False(pixels.GetPixel(100, 100).ToColor()!.FuzzyEquals(expected, new Percentage(4)));
                }

                break;
            case "profiled CMYK":
                Assert.True(image.TransformColorSpace(ColorProfiles.SRGB, ColorProfiles.USWebCoatedSWOP));
                break;
            case "unprofiled CMYK":
                image.ColorSpace = ColorSpace.CMYK;
                break;
            case "greyscale":
                image.ColorSpace = ColorSpace.Gray;
                break;
        }

        var result = Render(
            image.ToByteArray(format == PhotoFormat.Jpeg ? MagickFormat.Jpeg : MagickFormat.Png), format);

        foreach (var rendition in new[] { result.Large, result.Medium, result.Small })
        {
            using var webp = new MagickImage(rendition.Content.Span);
            AssertColor(webp, 100, 100, expected);
            using var pixels = webp.GetPixels();
            Assert.Equal(expected.A, pixels.GetPixel(100, 100).ToColor()!.A);
        }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Render_RecoversTheHeicFixture(bool cutOff)
    {
        var heic = TestPhotos.Instance.Heic;
        var result = Render(cutOff ? heic[..(heic.Length / 2)] : heic, PhotoFormat.Heic);

        Assert.Equal((3024, 4032), (result.OriginalWidth, result.OriginalHeight));
        AssertSize(result.Large, 1536, 2048);
        AssertSize(result.Medium, 960, 1280);
        AssertSize(result.Small, 300, 400);
    }

    [Fact]
    public void Render_RecoversCutOffJpegAndRefusesCutOffPng()
    {
        using var gradient = new MagickImage("gradient:orange-blue", new MagickReadSettings
        {
            Width = 512,
            Height = 512,
        });
        var jpeg = gradient.ToByteArray(MagickFormat.Jpeg);
        var png = gradient.ToByteArray(MagickFormat.Png);

        var result = Render(jpeg[..(jpeg.Length / 2)], PhotoFormat.Jpeg);

        AssertSize(result.Large, 512, 512);
        AssertSize(result.Medium, 512, 512);
        AssertSize(result.Small, 400, 400);
        using var webp = new MagickImage(result.Large.Content.Span);
        AssertColor(webp, 64, 8, new MagickColor("#fb9f04"));
        Assert.Throws<UnreadablePhotoException>(() => Render(png[..(png.Length / 2)], PhotoFormat.Png));
    }

    [Theory]
    [InlineData(100000, 100000)]
    [InlineData(12000, 9000)]
    [InlineData(20001, 16)]
    public void Render_RefusesOversizedHeaders(uint width, uint height)
    {
        var png = TestPhotos.Instance.CreatePngClaiming(width, height);

        Assert.Throws<UnreadablePhotoException>(() => Render(png, PhotoFormat.Png));
    }

    [Fact]
    public void Render_RefusesContentThatDoesNotMatchTheGivenFormat()
    {
        var jpeg = TestPhotos.Instance.CreateJpeg();

        Assert.Throws<UnreadablePhotoException>(() => Render(jpeg, PhotoFormat.Png));
    }

    [Fact]
    public async Task Render_TwoRotatedHundredMegapixelPhotosBothFit()
    {
        byte[] jpeg;
        using (var image = new MagickImage(MagickColors.Orange, 12500, 8000))
        {
            jpeg = JpegWithOrientation(image, 6);
        }

        using var start = new Barrier(2);
        var token = TestContext.Current.CancellationToken;
        var results = await Task.WhenAll(
            Task.Run(() => RenderTogether(jpeg, start, token), token),
            Task.Run(() => RenderTogether(jpeg, start, token), token));

        foreach (var result in results)
        {
            Assert.Equal((8000, 12500), (result.OriginalWidth, result.OriginalHeight));
            AssertSize(result.Large, 1311, 2048);
            AssertSize(result.Small, 256, 400);
        }
    }

    private static byte[] JpegWithOrientation(MagickImage image, ushort orientation)
    {
        var profile = new ExifProfile();
        profile.SetValue(ExifTag.Orientation, orientation);
        image.SetProfile(profile);
        image.Orientation = (Orientation)orientation;
        return image.ToByteArray(MagickFormat.Jpeg);
    }

    private static void AssertSize(RenderedRendition rendition, int width, int height)
    {
        Assert.Equal((width, height), (rendition.Width, rendition.Height));
        var info = new MagickImageInfo(rendition.Content.Span);
        Assert.Equal(MagickFormat.WebP, info.Format);
        Assert.Equal(((uint)width, (uint)height), (info.Width, info.Height));
    }

    private static void AssertColor(MagickImage image, int x, int y, MagickColor expected)
    {
        using var pixels = image.GetPixels();
        var actual = pixels.GetPixel(x, y).ToColor()!;
        Assert.True(actual.FuzzyEquals(expected, new Percentage(5)), $"({x}, {y}) is {actual}, expected {expected}");
    }

    private RenderedPhoto RenderTogether(byte[] jpeg, Barrier start, CancellationToken cancellationToken)
    {
        var path = Write(jpeg);
        Assert.True(start.SignalAndWait(TimeSpan.FromSeconds(30), cancellationToken));
        return _renderer.Render(path, PhotoFormat.Jpeg);
    }

    private RenderedPhoto Render(byte[] bytes, PhotoFormat format)
    {
        return _renderer.Render(Write(bytes), format);
    }

    private string Write(byte[] bytes)
    {
        var path = Path.Combine(_folder.FolderPath, Guid.NewGuid().ToString());
        File.WriteAllBytes(path, bytes);
        return path;
    }
}
