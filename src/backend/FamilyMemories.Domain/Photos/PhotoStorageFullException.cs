using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Photos;

/// <summary>
/// The photo disk has less free space than the reserve, so no photo is accepted (SPEC-005 plan DEC-512).
/// </summary>
public sealed class PhotoStorageFullException(long freeBytes)
    : InsufficientStorageException(
        $"Photos are not accepted while the photo disk has less than {FreeSpaceLimits.RESERVE_BYTES} bytes free."),
        ICodedException
{
    public string Code => "photo_storage_full";

    /// <summary>
    /// For the log only: the person is not told.
    /// </summary>
    public long FreeBytes { get; } = freeBytes;
}
