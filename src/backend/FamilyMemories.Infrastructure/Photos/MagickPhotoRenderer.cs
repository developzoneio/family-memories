using FamilyMemories.Application.Photos;
using FamilyMemories.Domain.Photos;
using ImageMagick;

namespace FamilyMemories.Infrastructure.Photos;

public sealed class MagickPhotoRenderer : IPhotoRenderer
{
    private const uint LARGE_EDGE = 2048;
    private const uint LARGE_QUALITY = 82;

    private const ulong MAX_MEMORY = 1024 * 1024 * 1024;

    // One more than allowed: the library refuses a photo that equals its limit
    private const ulong AREA_LIMIT = PhotoLimits.MAX_PIXELS + 1;

    public MagickPhotoRenderer()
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

    public RenderedPhoto RenderLarge(Stream heicPhoto)
    {
        using var image = Read(heicPhoto);
        image.AutoOrient();
        var (width, height) = (image.Width, image.Height);

        // Only ever smaller
        image.Resize(new MagickGeometry(LARGE_EDGE, LARGE_EDGE) { Greater = true });
        image.Strip();
        image.Quality = LARGE_QUALITY;
        return new RenderedPhoto(
            (int)width, (int)height, (int)image.Width, (int)image.Height, image.ToByteArray(MagickFormat.WebP));
    }

    private MagickImage Read(Stream photo)
    {
        try
        {
            // The format is given, so the library never chooses another decoder from the content
            return new MagickImage(photo, new MagickReadSettings { Format = MagickFormat.Heic });
        }
        catch (MagickException exception)
        {
            throw new UnreadablePhotoException(exception.Message);
        }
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
