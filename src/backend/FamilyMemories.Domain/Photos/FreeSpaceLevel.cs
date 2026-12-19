namespace FamilyMemories.Domain.Photos;

/// <summary>
/// How much space is left on the photo disk (SPEC-005 plan DEC-512).
/// </summary>
public enum FreeSpaceLevel
{
    Enough,

    /// <summary>
    /// Less than 50 GiB: the Admin is warned early.
    /// </summary>
    Low,

    /// <summary>
    /// Less than the reserve of 10 GiB: uploads stop.
    /// </summary>
    Stopped,
}
