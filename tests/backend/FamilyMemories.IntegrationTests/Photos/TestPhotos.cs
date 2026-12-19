using System.Buffers.Binary;
using System.IO.Compression;
using System.Text;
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
    private const int PNG_HEADER_END = 33;
    private const int BOX_HEADER = 8;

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

    /// <summary>
    /// A photo with these chunks of metadata, each as its type and its data.
    /// </summary>
    public byte[] CreatePngWith(params IEnumerable<(string Type, byte[] Data)> chunks)
    {
        var photo = CreatePng();
        using var result = new MemoryStream();
        result.Write(photo.AsSpan(..PNG_HEADER_END));
        foreach (var (type, data) in chunks)
        {
            byte[] content = [.. Encoding.ASCII.GetBytes(type), .. data];
            WriteNumber(result, (uint)data.Length);
            result.Write(content);
            WriteNumber(result, GetPngChecksum(content));
        }

        result.Write(photo.AsSpan(PNG_HEADER_END..));
        return result.ToArray();
    }

    /// <summary>
    /// The data of a compressed PNG chunk: what comes before the compressed part, and how long that part expands to.
    /// </summary>
    public byte[] Compress(string start, int expandedLength)
    {
        using var result = new MemoryStream();
        result.Write(Encoding.Latin1.GetBytes(start));
        using (var compressed = new ZLibStream(result, CompressionLevel.SmallestSize, leaveOpen: true))
        {
            compressed.Write(Enumerable.Repeat((byte)'a', expandedLength).ToArray());
        }

        return result.ToArray();
    }

    public byte[] CreateJpegWithComments(int count)
    {
        var photo = CreateJpeg();

        // After the start of the image: the marker of a comment, its length, and one letter
        return [.. photo[..2], .. Enumerable.Repeat<byte[]>([0xFF, 0xFE, 0, 3, (byte)'x'], count).SelectMany(x => x),
            .. photo[2..]];
    }

    /// <summary>
    /// The HEIC photo with one more piece of metadata, which names the same bytes of the file again and again.
    /// </summary>
    public byte[] CreateHeicWithRepeatedMetadata(int length, int repeats)
    {
        const ushort item = 1000;
        var photo = Heic;
        var metaStart = ReadNumber(photo, 0);
        var metaEnd = metaStart + ReadNumber(photo, metaStart);
        using var result = new MemoryStream();

        // The old box becomes free space, so that everything after it stays in its place
        result.Write(photo.AsSpan(..metaEnd));
        result.Position = metaStart + 4;
        result.Write("free"u8);
        result.Position = result.Length;
        result.Write(photo.AsSpan(metaEnd..));
        var dataStart = (uint)result.Length + BOX_HEADER;
        WriteBox(result, "mdat", Enumerable.Repeat((byte)'x', length).ToArray());

        using var meta = new MemoryStream();
        meta.Write(photo.AsSpan(metaStart + BOX_HEADER, 4));
        for (var start = metaStart + BOX_HEADER + 4; start < metaEnd; start += ReadNumber(photo, start))
        {
            var type = Encoding.ASCII.GetString(photo, start + 4, 4);
            using var box = new MemoryStream();
            box.Write(photo.AsSpan((start + BOX_HEADER)..(start + ReadNumber(photo, start))));
            switch (type)
            {
                case "iloc":
                    AddOne(box, countStart: 6);
                    box.Write([item >> 8, item & 0xFF, 0, 0, 0, 0, 0, 0, 0, 0, 0, (byte)repeats]);
                    for (var repeat = 0; repeat < repeats; repeat++)
                    {
                        WriteNumber(box, dataStart);
                        WriteNumber(box, (uint)length);
                    }

                    break;
                case "iinf":
                    AddOne(box, countStart: 4);
                    WriteBox(box, "infe",
                        [2, 0, 0, 0, item >> 8, item & 0xFF, 0, 0, .. "mime\0application/rdf+xml\0\0"u8]);
                    break;
                case "iref":
                    // It describes the main image, whose number the box "pitm" holds
                    var main = photo.AsSpan().IndexOf("pitm"u8) + 8;
                    WriteBox(box, "cdsc", [item >> 8, item & 0xFF, 0, 1, photo[main], photo[main + 1]]);
                    break;
            }

            WriteBox(meta, type, box.ToArray());
        }

        WriteBox(result, "meta", meta.ToArray());
        return result.ToArray();
    }

    /// <summary>
    /// The HEIC photo with one more colour property of the given length, holding an ICC profile of invented bytes.
    /// </summary>
    public byte[] CreateHeicWithColourProfile(int length)
    {
        var photo = Heic;
        var metaStart = ReadNumber(photo, 0);
        var metaEnd = metaStart + ReadNumber(photo, metaStart);
        using var result = new MemoryStream();

        // The old box becomes free space, so that everything after it stays in its place
        result.Write(photo);
        result.Position = metaStart + 4;
        result.Write("free"u8);
        result.Position = result.Length;

        using var meta = new MemoryStream();
        meta.Write(photo.AsSpan(metaStart + BOX_HEADER, 4));
        for (var start = metaStart + BOX_HEADER + 4; start < metaEnd; start += ReadNumber(photo, start))
        {
            var type = Encoding.ASCII.GetString(photo, start + 4, 4);
            var content = photo[(start + BOX_HEADER)..(start + ReadNumber(photo, start))];
            if (type == "iprp")
            {
                content = AddColourProperty(content, length);
            }

            WriteBox(meta, type, content);
        }

        WriteBox(result, "meta", meta.ToArray());
        return result.ToArray();
    }

    private static byte[] AddColourProperty(byte[] properties, int length)
    {
        using var result = new MemoryStream();
        for (var start = 0; start < properties.Length; start += ReadNumber(properties, start))
        {
            var type = Encoding.ASCII.GetString(properties, start + 4, 4);
            using var box = new MemoryStream();
            box.Write(properties.AsSpan((start + BOX_HEADER)..(start + ReadNumber(properties, start))));
            if (type == "ipco")
            {
                WriteBox(box, "colr", [.. "prof"u8, .. Enumerable.Repeat((byte)'c', length)]);
            }

            WriteBox(result, type, box.ToArray());
        }

        return result.ToArray();
    }

    private static int ReadNumber(byte[] data, int start)
    {
        return (int)BinaryPrimitives.ReadUInt32BigEndian(data.AsSpan(start));
    }

    private static void WriteNumber(Stream stream, uint value)
    {
        Span<byte> bytes = stackalloc byte[4];
        BinaryPrimitives.WriteUInt32BigEndian(bytes, value);
        stream.Write(bytes);
    }

    private static void WriteBox(Stream stream, string type, byte[] content)
    {
        WriteNumber(stream, (uint)content.Length + BOX_HEADER);
        stream.Write(Encoding.ASCII.GetBytes(type));
        stream.Write(content);
    }

    private static void AddOne(MemoryStream box, int countStart)
    {
        // The fixture has fewer than 255 items
        box.GetBuffer()[countStart + 1]++;
        box.Position = box.Length;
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
