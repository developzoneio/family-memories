using System.Buffers.Binary;

namespace FamilyMemories.Domain.Photos;

/// <summary>
/// Recognizes a photo by its first bytes, whatever its name says (SPEC-005 NFR-503).
/// </summary>
public sealed class PhotoFormatDetector
{
    /// <summary>
    /// How many bytes to read from the start of a file. A shorter file is given whole.
    /// </summary>
    public const int HEADER_LENGTH = 256;

    private const int BRAND_LENGTH = 4;
    private const int BOX_TYPE_START = 4;
    private const int MAIN_BRAND_START = 8;
    private const int COMPATIBLE_BRANDS_START = 16;

    private static ReadOnlySpan<byte> JpegStart => [0xFF, 0xD8, 0xFF];

    private static ReadOnlySpan<byte> PngStart => [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

    /// <returns>The format, or <c>null</c> when the file is not a photo that is accepted.</returns>
    public PhotoFormat? Detect(ReadOnlySpan<byte> header)
    {
        if (header.StartsWith(JpegStart) == true)
        {
            return PhotoFormat.Jpeg;
        }

        if (header.StartsWith(PngStart) == true)
        {
            return PhotoFormat.Png;
        }

        return IsHeic(header) == true ? PhotoFormat.Heic : null;
    }

    /// <summary>
    /// HEIC, AVIF and MP4 files all start with a box that names their brands: its length, "ftyp", the main brand, a
    /// version, and the compatible brands.
    /// </summary>
    private bool IsHeic(ReadOnlySpan<byte> header)
    {
        if (header.Length < COMPATIBLE_BRANDS_START
            || header[BOX_TYPE_START..MAIN_BRAND_START].SequenceEqual("ftyp"u8) == false)
        {
            return false;
        }

        var length = BinaryPrimitives.ReadUInt32BigEndian(header);
        if (length < COMPATIBLE_BRANDS_START || length > header.Length || length % BRAND_LENGTH != 0)
        {
            return false;
        }

        var mainBrand = header.Slice(MAIN_BRAND_START, BRAND_LENGTH);
        if (IsHeicBrand(mainBrand) == true)
        {
            return true;
        }

        // A still image of any kind: the compatible brands say which. Image sequences have another main brand.
        return mainBrand.SequenceEqual("mif1"u8) == true
            && HasHeicBrand(header[COMPATIBLE_BRANDS_START..(int)length]) == true;
    }

    private bool HasHeicBrand(ReadOnlySpan<byte> brands)
    {
        for (var start = 0; start < brands.Length; start += BRAND_LENGTH)
        {
            if (IsHeicBrand(brands.Slice(start, BRAND_LENGTH)) == true)
            {
                return true;
            }
        }

        return false;
    }

    private bool IsHeicBrand(ReadOnlySpan<byte> brand)
    {
        // The second one has 10 bits per colour
        return brand.SequenceEqual("heic"u8) == true || brand.SequenceEqual("heix"u8) == true;
    }
}
