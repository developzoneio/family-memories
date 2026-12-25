namespace FamilyMemories.Application.Photos;

/// <summary>
/// The WebP renditions and the original dimensions once upright.
/// </summary>
public sealed record RenderedPhoto(
    int OriginalWidth, int OriginalHeight, RenderedRendition Large, RenderedRendition Medium, RenderedRendition Small);

public sealed record RenderedRendition(int Width, int Height, ReadOnlyMemory<byte> Content);
