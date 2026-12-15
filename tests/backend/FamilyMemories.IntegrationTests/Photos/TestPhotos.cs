using System.Buffers.Binary;
using ImageMagick;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// Invented photos. Huge ones only claim their size in the header, as a hostile file would.
/// </summary>
public sealed class TestPhotos
{
    private const int PNG_WIDTH_START = 16;
    private const int PNG_HEIGHT_START = 20;
    private const int PNG_CHECKED_START = 12;
    private const int PNG_CHECKSUM_START = 29;

    public static TestPhotos Instance { get; } = new();

    public byte[] Heic { get; } =
        File.ReadAllBytes(Path.Combine(AppContext.BaseDirectory, "Photos", "portrait.heic"));

    public byte[] CreateJpeg()
    {
        return Create(MagickFormat.Jpeg);
    }

    public byte[] CreatePng()
    {
        return Create(MagickFormat.Png);
    }

    /// <summary>
    /// A photo that can be read and has exactly this many bytes.
    /// </summary>
    public byte[] CreateJpegOfLength(int length)
    {
        // Whatever follows the end of the image is ignored when reading it
        var photo = CreateJpeg();
        Array.Resize(ref photo, length);
        return photo;
    }

    public byte[] CreateJpegClaiming(ushort width, ushort height)
    {
        var photo = CreateJpeg();

        // The frame header: its marker, its length, the precision, then the height and the width
        var frame = photo.AsSpan().IndexOf<byte>([0xFF, 0xC0]);
        Assert.True(frame > 0);
        BinaryPrimitives.WriteUInt16BigEndian(photo.AsSpan(frame + 5), height);
        BinaryPrimitives.WriteUInt16BigEndian(photo.AsSpan(frame + 7), width);
        return photo;
    }

    public byte[] CreatePngClaiming(uint width, uint height)
    {
        var photo = CreatePng();
        BinaryPrimitives.WriteUInt32BigEndian(photo.AsSpan(PNG_WIDTH_START), width);
        BinaryPrimitives.WriteUInt32BigEndian(photo.AsSpan(PNG_HEIGHT_START), height);
        BinaryPrimitives.WriteUInt32BigEndian(
            photo.AsSpan(PNG_CHECKSUM_START), GetPngChecksum(photo.AsSpan(PNG_CHECKED_START..PNG_CHECKSUM_START)));
        return photo;
    }

    private byte[] Create(MagickFormat format)
    {
        using var image = new MagickImage(MagickColors.Orange, 64, 48);
        return image.ToByteArray(format);
    }

    private uint GetPngChecksum(ReadOnlySpan<byte> data)
    {
        var checksum = uint.MaxValue;
        foreach (var value in data)
        {
            checksum ^= value;
            for (var bit = 0; bit < 8; bit++)
            {
                checksum = (checksum & 1) == 1 ? (checksum >> 1) ^ 0xEDB88320 : checksum >> 1;
            }
        }

        return ~checksum;
    }
}
