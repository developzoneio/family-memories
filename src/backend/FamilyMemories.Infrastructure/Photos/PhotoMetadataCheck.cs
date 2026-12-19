using System.Buffers;
using System.Buffers.Binary;
using System.IO.Compression;
using FamilyMemories.Domain.Photos;

namespace FamilyMemories.Infrastructure.Photos;

/// <summary>
/// Refuses a photo whose metadata is far larger than that of any real one, without decoding it (SPEC-005 plan §6).
/// Damage is left to the decoder to judge.
/// </summary>
/// <param name="maxParts">How many pieces of metadata a JPEG or PNG may have.</param>
/// <param name="maxExpandedBytes">
/// How long the compressed metadata of a PNG may be in total, once expanded, and the colour properties of a HEIC.
/// </param>
public sealed class PhotoMetadataCheck(int maxParts, int maxExpandedBytes)
{
    private const int FILE_BUFFER = 64 * 1024;

    private const int PNG_SIGNATURE = 8;
    private const int PNG_CHECKSUM = 4;

    private const int JPEG_MARKER = 0xFF;
    private const int JPEG_COMMENT = 0xFE;
    private const int JPEG_END = 0xD9;

    private const int BOX_HEADER = 8;
    private const int BOX_VERSION = 4;

    /// <exception cref="UnreadablePhotoException">The photo has more metadata than allowed.</exception>
    public void Check(string filePath, PhotoFormat format)
    {
        using var file = new FileStream(filePath, new FileStreamOptions
        {
            Share = FileShare.Read | FileShare.Delete,
            BufferSize = FILE_BUFFER,
        });
        switch (format)
        {
            case PhotoFormat.Jpeg:
                CheckJpeg(file);
                break;
            case PhotoFormat.Png:
                CheckPng(file);
                break;
            case PhotoFormat.Heic:
                CheckHeic(file);
                break;
            default:
                throw new ArgumentOutOfRangeException(nameof(format), format, message: null);
        }
    }

    /// <summary>
    /// Counts the comments and the application segments. They may also stand between the scans of the image, so the
    /// whole file is searched.
    /// </summary>
    private void CheckJpeg(FileStream file)
    {
        Span<byte> length = stackalloc byte[2];
        var parts = 0;
        while (ReadJpegMarker(file) is { } marker && marker != JPEG_END)
        {
            // A zero is part of the pixels. These have no length: restarts, the start of the image, and TEM
            if (marker is 0x00 or 0x01 or (>= 0xD0 and <= 0xD8))
            {
                continue;
            }

            if (file.ReadAtLeast(length, length.Length, throwOnEndOfStream: false) < length.Length)
            {
                return;
            }

            if (marker is JPEG_COMMENT or (>= 0xE0 and <= 0xEF))
            {
                parts = CountPart(parts);
            }

            // The length counts itself
            file.Seek(Math.Max(0, BinaryPrimitives.ReadUInt16BigEndian(length) - length.Length), SeekOrigin.Current);
        }
    }

    /// <returns>The byte that says what follows, or <c>null</c> at the end of the file.</returns>
    private int? ReadJpegMarker(FileStream file)
    {
        int value;
        do
        {
            value = file.ReadByte();
        }
        while (value is not (-1 or JPEG_MARKER));

        while (value == JPEG_MARKER)
        {
            value = file.ReadByte();
        }

        return value == -1 ? null : value;
    }

    private void CheckPng(FileStream file)
    {
        Span<byte> header = stackalloc byte[8];
        var (parts, expandedBytes) = (0, 0);
        file.Position = PNG_SIGNATURE;
        while (file.ReadAtLeast(header, header.Length, throwOnEndOfStream: false) == header.Length)
        {
            var type = header[4..];
            if (type.SequenceEqual("IEND"u8) == true)
            {
                return;
            }

            var end = file.Position + BinaryPrimitives.ReadUInt32BigEndian(header) + PNG_CHECKSUM;
            if (type.SequenceEqual("IDAT"u8) == false)
            {
                parts = CountPart(parts);
                if (FindCompressedPart(file, type, end) == true)
                {
                    expandedBytes += MeasureExpanded(file, maxExpandedBytes - expandedBytes);
                }
            }

            file.Position = end;
        }
    }

    /// <summary>
    /// Moves to the compressed part of a chunk of text or of a colour profile, if it has one.
    /// </summary>
    private bool FindCompressedPart(FileStream file, ReadOnlySpan<byte> type, long end)
    {
        if (type.SequenceEqual("zTXt"u8) == true || type.SequenceEqual("iCCP"u8) == true)
        {
            // Its name, then the method of compression
            return SkipText(file, end) == true && file.ReadByte() == 0;
        }

        // Its name, whether it is compressed, the method, its language, and its translated name
        return type.SequenceEqual("iTXt"u8) == true
            && SkipText(file, end) == true && file.ReadByte() == 1
            && file.ReadByte() == 0
            && SkipText(file, end) == true && SkipText(file, end) == true;
    }

    private bool SkipText(FileStream file, long end)
    {
        while (file.Position < end)
        {
            if (file.ReadByte() is 0 or -1)
            {
                return true;
            }
        }

        return false;
    }

    /// <returns>How many bytes it expands to, without keeping them.</returns>
    private int MeasureExpanded(FileStream file, int allowedBytes)
    {
        var buffer = ArrayPool<byte>.Shared.Rent(FILE_BUFFER);
        var total = 0;
        try
        {
            using var expanded = new ZLibStream(file, CompressionMode.Decompress, leaveOpen: true);
            int read;
            while ((read = expanded.Read(buffer)) > 0)
            {
                total += read;
                if (total > allowedBytes)
                {
                    throw new UnreadablePhotoException("The compressed metadata is too long.");
                }
            }
        }
        catch (InvalidDataException)
        {
            // Damaged, so the decoder leaves it out
        }
        finally
        {
            ArrayPool<byte>.Shared.Return(buffer);
        }

        return total;
    }

    /// <summary>
    /// The box "iloc" says in which places of the file each item is. An item can name the same place many times, and
    /// then becomes far longer than the file when the decoder puts it together. The colour properties ("colr") are
    /// read whole at every read, so they are bounded like the expanded metadata of a PNG.
    /// </summary>
    private void CheckHeic(FileStream file)
    {
        foreach (var meta in FindBoxes(file, 0, file.Length, "meta"))
        {
            CheckColourProperties(file, meta);
            foreach (var locations in FindBoxes(file, meta.Start + BOX_VERSION, meta.End, "iloc"))
            {
                // Longer than the file only if the photo is damaged
                var content = new byte[Math.Min(locations.End, file.Length) - locations.Start];
                file.Position = locations.Start;
                file.ReadExactly(content);
                CheckItemLocations(content, file.Length);
            }
        }
    }

    private void CheckColourProperties(FileStream file, (long Start, long End) meta)
    {
        long total = 0;
        foreach (var properties in FindBoxes(file, meta.Start + BOX_VERSION, meta.End, "iprp"))
        {
            foreach (var container in FindBoxes(file, properties.Start, properties.End, "ipco"))
            {
                foreach (var colour in FindBoxes(file, container.Start, container.End, "colr"))
                {
                    total += colour.End - colour.Start;
                    if (total > maxExpandedBytes)
                    {
                        throw new UnreadablePhotoException("The colour profile is too long.");
                    }
                }
            }
        }
    }

    private List<(long Start, long End)> FindBoxes(FileStream file, long start, long end, string name)
    {
        Span<byte> header = stackalloc byte[BOX_HEADER];
        var boxes = new List<(long Start, long End)>();
        end = Math.Min(end, file.Length);
        while (start + BOX_HEADER <= end)
        {
            file.Position = start;
            file.ReadExactly(header);
            long length = BinaryPrimitives.ReadUInt32BigEndian(header);
            var isWanted = header[4..].SequenceEqual(System.Text.Encoding.ASCII.GetBytes(name));
            var content = start + BOX_HEADER;
            if (length == 1 && content + BOX_HEADER <= end)
            {
                // The real length follows
                file.ReadExactly(header);
                length = BinaryPrimitives.ReadInt64BigEndian(header);
                content += BOX_HEADER;
            }

            // Zero means up to the end
            var boxEnd = length == 0 ? end : start + Math.Min(length, end - start);
            if (boxEnd < content)
            {
                break;
            }

            if (isWanted == true)
            {
                boxes.Add((content, boxEnd));
            }

            start = boxEnd;
        }

        return boxes;
    }

    private void CheckItemLocations(ReadOnlySpan<byte> content, long fileLength)
    {
        var reader = new NumberReader(content);
        var version = reader.Read(1);
        reader.Read(3);
        var sizes = reader.Read(2);
        var offsetSize = (int)(sizes >> 12) & 0xF;
        var lengthSize = (int)(sizes >> 8) & 0xF;
        var baseOffsetSize = (int)(sizes >> 4) & 0xF;
        var indexSize = version == 0 ? 0 : (int)sizes & 0xF;
        var idSize = version < 2 ? 2 : 4;
        var items = reader.Read(idSize);
        for (ulong item = 0; item < items && reader.HasEnded == false; item++)
        {
            // Its number, how its places are counted, and the file it is in
            reader.Read(idSize);
            reader.Read(version == 0 ? 0 : 2);
            reader.Read(2);
            reader.Read(baseOffsetSize);
            var places = reader.Read(2);
            var allowedBytes = (ulong)fileLength;
            for (ulong place = 0; place < places && reader.HasEnded == false; place++)
            {
                reader.Read(indexSize);
                reader.Read(offsetSize);
                var length = reader.Read(lengthSize);

                // Without a length it is everything
                length = length == 0 ? (ulong)fileLength : length;
                if (length > allowedBytes)
                {
                    throw new UnreadablePhotoException("An item is longer than the file.");
                }

                allowedBytes -= length;
            }
        }
    }

    private int CountPart(int parts)
    {
        if (parts == maxParts)
        {
            throw new UnreadablePhotoException("There are too many pieces of metadata.");
        }

        return parts + 1;
    }

    /// <summary>
    /// Reads numbers one after another. Past the end it reads zeros.
    /// </summary>
    private ref struct NumberReader(ReadOnlySpan<byte> content)
    {
        private ReadOnlySpan<byte> _rest = content;

        public bool HasEnded { get; private set; }

        public ulong Read(int bytes)
        {
            if (bytes > _rest.Length)
            {
                HasEnded = true;
                _rest = [];
                return 0;
            }

            ulong value = 0;
            foreach (var part in _rest[..bytes])
            {
                value = (value << 8) | part;
            }

            _rest = _rest[bytes..];
            return value;
        }
    }
}
