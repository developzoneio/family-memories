namespace FamilyMemories.Application.Photos;

/// <summary>
/// Both WebP renditions and the original dimensions once upright.
/// </summary>
public sealed record RenderedPhoto(
    int OriginalWidth, int OriginalHeight, RenderedRendition Large, RenderedRendition Small);

public sealed record RenderedRendition(int Width, int Height, ReadOnlyMemory<byte> Content);
