namespace FamilyMemories.Domain.Photos;

/// <summary>
/// When uploads stop, and when the Admin is warned (SPEC-005 plan DEC-512, R-511). Fixed in the code: a setting with a
/// wrong value would remove the protection.
/// </summary>
public sealed class FreeSpaceLimits
{
    /// <summary>
    /// 10 GiB. Exactly the reserve is enough for an upload.
    /// </summary>
    public const long RESERVE_BYTES = 10L * 1024 * 1024 * 1024;

    /// <summary>
    /// 50 GiB.
    /// </summary>
    public const long LOW_BYTES = 50L * 1024 * 1024 * 1024;

    public bool IsUploadAllowed(long freeBytes)
    {
        return freeBytes >= RESERVE_BYTES;
    }

    public FreeSpaceLevel GetLevel(long freeBytes)
    {
        if (IsUploadAllowed(freeBytes) == false)
        {
            return FreeSpaceLevel.Stopped;
        }

        return freeBytes < LOW_BYTES ? FreeSpaceLevel.Low : FreeSpaceLevel.Enough;
    }
}
