namespace FamilyMemories.Application.Photos;

/// <summary>
/// The large rendition of a photo, in WebP, and the sizes of both once upright.
/// </summary>
public sealed record RenderedPhoto(
    int OriginalWidth, int OriginalHeight, int Width, int Height, ReadOnlyMemory<byte> Content);
