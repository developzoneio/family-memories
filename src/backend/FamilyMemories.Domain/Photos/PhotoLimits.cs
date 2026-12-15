namespace FamilyMemories.Domain.Photos;

/// <summary>
/// How large a photo may be (SPEC-005 plan DEC-509). Each limit itself is still allowed.
/// </summary>
public sealed class PhotoLimits
{
    /// <summary>
    /// 25 MB.
    /// </summary>
    public const int MAX_BYTES = 25 * 1024 * 1024;

    public const int MAX_SIDE = 20_000;
    public const int MAX_PIXELS = 100_000_000;

    public bool IsFileSizeAllowed(long bytes)
    {
        return bytes is > 0 and <= MAX_BYTES;
    }

    public bool IsImageSizeAllowed(long width, long height)
    {
        // The sides come first, so that the product always fits
        return width is > 0 and <= MAX_SIDE
            && height is > 0 and <= MAX_SIDE
            && width * height <= MAX_PIXELS;
    }
}
