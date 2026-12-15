using FamilyMemories.Domain.Photos;

namespace FamilyMemories.Application.Photos;

/// <summary>
/// The files of the photos (SPEC-005 plan §4).
/// </summary>
public interface IPhotoStorage
{
    /// <summary>
    /// Writes a file to the folder for what arrives, without keeping it in memory.
    /// </summary>
    /// <exception cref="PhotoTooLargeException">It has more bytes than a photo may have.</exception>
    /// <exception cref="PhotoMissingException">It ended too early.</exception>
    Task<IIncomingPhoto> ReceiveAsync(Guid id, Stream content, CancellationToken cancellationToken);

    /// <summary>
    /// Moves the file, unchanged, to its place among the originals.
    /// </summary>
    void KeepOriginal(IIncomingPhoto photo, PhotoFormat format, DateTimeOffset createdAt);

    string GetOriginalPath(Photo photo);

    bool HasRenditions(Photo photo);

    /// <summary>
    /// Stages both WebPs in the incoming folder, then moves them to their final paths with replacement.
    /// </summary>
    Task SaveRenditionsAsync(Photo photo, RenderedPhoto rendered, CancellationToken cancellationToken);

    /// <returns>The WebP file, or <c>null</c> when there is none.</returns>
    Stream? OpenRendition(Photo photo, RenditionSize size);

    /// <summary>
    /// Deletes the original and the renditions. A file that cannot be deleted is logged and stays.
    /// </summary>
    void Delete(Photo photo);

    /// <returns>The free space on the disk that holds the photos.</returns>
    long GetFreeBytes();
}
