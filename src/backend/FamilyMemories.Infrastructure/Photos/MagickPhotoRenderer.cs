using FamilyMemories.Application.Photos;
using FamilyMemories.Domain.Photos;
using ImageMagick;

namespace FamilyMemories.Infrastructure.Photos;

public sealed class MagickPhotoRenderer : IPhotoRenderer
{
    private const uint LARGE_EDGE = 2048;
    private const uint LARGE_QUALITY = 82;

    // For a photo as wide as a phone: 390 px at scale 3 are 1170 (SPEC-005 plan DEC-513)
    private const uint MEDIUM_EDGE = 1280;
    private const uint MEDIUM_QUALITY = 80;

    private const uint SMALL_EDGE = 400;
    private const uint SMALL_QUALITY = 75;

    // The decoders keep metadata outside the memory limit below, so it is checked before they read the file
    private const int MAX_METADATA_PARTS = 1000;
    private const int MAX_EXPANDED_METADATA = 8 * 1024 * 1024;

    private const ulong MAX_MEMORY = 1024 * 1024 * 1024;

    // One more than allowed: the library refuses a photo that equals its limit
    private const ulong AREA_LIMIT = PhotoLimits.MAX_PIXELS + 1;

    private readonly PhotoLimits _limits = new();
    private readonly PhotoMetadataCheck _metadata = new(MAX_METADATA_PARTS, MAX_EXPANDED_METADATA);

    static MagickPhotoRenderer()
    {
        // For the whole process. A photo that needs more fails, instead of using the disk (SPEC-005 plan §6)
        ResourceLimits.Width = PhotoLimits.MAX_SIDE;
        ResourceLimits.Height = PhotoLimits.MAX_SIDE;
        ResourceLimits.Area = AREA_LIMIT;
        ResourceLimits.Memory = MAX_MEMORY;
        ResourceLimits.MaxMemoryRequest = MAX_MEMORY;
        ResourceLimits.Disk = 0;
    }

    public (long Width, long Height) ReadSize(string filePath, PhotoFormat format)
    {
        _metadata.Check(filePath, format);
        try
        {
            var image = new MagickImageInfo(
                new FileInfo(filePath), new MagickReadSettings { Format = GetMagickFormat(format) });
            return (image.Width, image.Height);
        }
        catch (MagickException exception)
        {
            throw new UnreadablePhotoException(exception.Message);
        }
    }

    public RenderedPhoto Render(string filePath, PhotoFormat format)
    {
        // This also checks the metadata
        var size = ReadSize(filePath, format);
        if (_limits.IsImageSizeAllowed(size.Width, size.Height) == false)
        {
            throw new UnreadablePhotoException("The photo dimensions exceed the rendering limits.");
        }

        try
        {
            // The format is given, so the library never chooses another decoder from the content
            using var image = new MagickImage(
                new FileInfo(filePath), new MagickReadSettings { Format = GetMagickFormat(format) });
            var (width, height) = ((int)image.Width, (int)image.Height);
            if (image.Orientation is Orientation.LeftTop or Orientation.RightTop
                or Orientation.RightBottom or Orientation.LeftBottom)
            {
                (width, height) = (height, width);
            }

            // Two full-size rotations can exhaust the shared pixel cache
            image.Resize(new MagickGeometry(LARGE_EDGE, LARGE_EDGE) { Greater = true });
            image.AutoOrient();
            if (image.TransformColorSpace(ColorProfiles.SRGB) == false)
            {
                image.ColorSpace = ColorSpace.sRGB;
            }

            image.Strip();
            var large = WriteWebP(image, LARGE_QUALITY);

            image.Resize(new MagickGeometry(MEDIUM_EDGE, MEDIUM_EDGE) { Greater = true });
            var medium = WriteWebP(image, MEDIUM_QUALITY);

            image.Resize(new MagickGeometry(SMALL_EDGE, SMALL_EDGE) { Greater = true });
            var small = WriteWebP(image, SMALL_QUALITY);
            return new RenderedPhoto(width, height, large, medium, small);
        }
        catch (MagickException exception)
        {
            throw new UnreadablePhotoException(exception.Message);
        }
    }

    private RenderedRendition WriteWebP(MagickImage image, uint quality)
    {
        image.Quality = quality;
        return new RenderedRendition((int)image.Width, (int)image.Height, image.ToByteArray(MagickFormat.WebP));
    }

    private MagickFormat GetMagickFormat(PhotoFormat format)
    {
        return format switch
        {
            PhotoFormat.Jpeg => MagickFormat.Jpeg,
            PhotoFormat.Png => MagickFormat.Png,
            PhotoFormat.Heic => MagickFormat.Heic,
            _ => throw new ArgumentOutOfRangeException(nameof(format), format, message: null),
        };
    }
}
