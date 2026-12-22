using FamilyMemories.Application.Access;
using FamilyMemories.Domain.Access;
using FamilyMemories.Domain.Photos;

namespace FamilyMemories.Application.Photos;

/// <summary>
/// Stores, lists, shows, retries and deletes photos (SPEC-005 US-501 … US-504, US-506; plan §5).
/// </summary>
public sealed class PhotoService(
    IPhotoStorage storage,
    IPhotoDisk disk,
    IPhotoStore store,
    IPhotoRenderer renderer,
    PhotoFormatDetector detector,
    PhotoLimits limits,
    FreeSpaceLimits freeSpace,
    TimeProvider clock)
{
    /// <summary>
    /// Called when an upload starts. An upload that has started is never stopped, so uploads at the same time can go
    /// slightly below the reserve (plan §5).
    /// </summary>
    /// <exception cref="PhotoStorageFullException">The photo disk has less free space than the reserve.</exception>
    public void EnsureRoomForUpload()
    {
        var freeBytes = disk.GetFreeBytes();
        if (freeSpace.IsUploadAllowed(freeBytes) == false)
        {
            throw new PhotoStorageFullException(freeBytes);
        }
    }

    /// <returns>The file, to be given to <see cref="StoreAsync"/> and disposed of in any case.</returns>
    /// <exception cref="PhotoTooLargeException">It has more bytes than a photo may have.</exception>
    /// <exception cref="PhotoMissingException">It ended too early.</exception>
    public Task<IIncomingPhoto> ReceiveAsync(Stream content, CancellationToken cancellationToken)
    {
        return storage.ReceiveAsync(Guid.CreateVersion7(clock.GetUtcNow()), content, cancellationToken);
    }

    /// <summary>
    /// Checks and stores a photo that has arrived. It cannot be cancelled: the person may be gone by now, but their
    /// photo is here.
    /// </summary>
    /// <exception cref="UnsupportedPhotoException">It is not a JPEG, PNG or HEIC photo.</exception>
    /// <exception cref="UnreadablePhotoException">It is damaged, or has too many pixels.</exception>
    public async Task<Photo> StoreAsync(IIncomingPhoto incoming, Guid uploaderId)
    {
        var format = detector.Detect(incoming.Header.Span) ?? throw new UnsupportedPhotoException();
        var (width, height) = renderer.ReadSize(incoming.FilePath, format);
        if (limits.IsImageSizeAllowed(width, height) == false)
        {
            throw new UnreadablePhotoException($"{width} x {height} px is too large.");
        }

        var photo = Photo.Store(
            incoming.Id, uploaderId, format, incoming.Bytes, incoming.Sha256, clock.GetUtcNow());

        // In this order: a photo in the database always has its original. If saving fails, the original stays, because
        // the database may have saved the photo all the same.
        storage.KeepOriginal(incoming, format, photo.CreatedAt);
        await store.AddAsync(photo);
        return photo;
    }

    /// <returns>The photos of this person, newest first, each with the post it is in.</returns>
    public Task<IReadOnlyList<MyPhoto>> ListMineAsync(Guid uploaderId, CancellationToken cancellationToken)
    {
        return store.ListByUploaderAsync(uploaderId, cancellationToken);
    }

    /// <summary>
    /// A photo in a post may be seen by every person with access, another one only by its uploader. The Admin is no
    /// exception (SPEC-007 FR-715).
    /// </summary>
    /// <returns>The WebP file.</returns>
    /// <exception cref="PhotoNotFoundException">
    /// There is no such photo, this person may not see it, or its renditions do not exist.
    /// </exception>
    public async Task<Stream> OpenRenditionAsync(
        Guid id, RenditionSize size, Guid memberId, CancellationToken cancellationToken)
    {
        var photo = await store.FindAsync(id, cancellationToken);
        if (photo?.State != PhotoState.Ready
            || (photo.UploaderId != memberId && await store.IsPostedAsync(id, cancellationToken) == false))
        {
            throw new PhotoNotFoundException(id);
        }

        return storage.OpenRendition(photo, size) ?? throw new PhotoNotFoundException(id);
    }

    /// <summary>
    /// Tries again to make the renditions of a failed photo. Does nothing to another one, so a second tap is harmless.
    /// </summary>
    /// <exception cref="PhotoNotFoundException">This person did not upload such a photo.</exception>
    public async Task RetryAsync(Guid id, CurrentMember member, CancellationToken cancellationToken)
    {
        var photo = await store.FindAsync(id, cancellationToken);
        if (photo?.UploaderId != member.Id)
        {
            throw new PhotoNotFoundException(id);
        }

        await store.RetryAsync(id, clock.GetUtcNow(), cancellationToken);
    }

    /// <summary>
    /// Deletes the photo for good. A posted photo goes from its post, and the last photo takes its post along
    /// (SPEC-007 FR-709).
    /// </summary>
    /// <param name="expected">What the page warned: the deletion goes ahead only if that is still true.</param>
    /// <exception cref="PhotoNotFoundException">
    /// There is no such photo, or it belongs to someone else and this person is not the Admin.
    /// </exception>
    /// <exception cref="PhotoChangedException">The warning is no longer true. Nothing was deleted.</exception>
    public async Task DeleteAsync(
        Guid id, PhotoWarning expected, CurrentMember member, CancellationToken cancellationToken)
    {
        // The uploader of a photo never changes, so this needs no lock
        var photo = await store.FindAsync(id, cancellationToken);
        if (photo is null || (photo.UploaderId != member.Id && member.Role != MemberRole.Admin))
        {
            throw new PhotoNotFoundException(id);
        }

        // In this order: a photo in the database always has its original
        if (await store.DeleteAsync(id, expected) == false)
        {
            throw new PhotoNotFoundException(id);
        }

        storage.Delete(photo);
    }

    public async Task<StorageUsage> GetUsageAsync(CancellationToken cancellationToken)
    {
        var (originals, renditions) = await store.SumBytesAsync(cancellationToken);
        var freeBytes = disk.GetFreeBytes();
        return new StorageUsage(originals, renditions, freeBytes, freeSpace.GetLevel(freeBytes));
    }
}
