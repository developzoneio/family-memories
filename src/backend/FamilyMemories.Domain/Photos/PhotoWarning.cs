namespace FamilyMemories.Domain.Photos;

/// <summary>
/// What the page warned before deleting a photo (SPEC-007 FR-709; plan §5).
/// </summary>
public enum PhotoWarning
{
    /// <summary>
    /// The photo is in no post.
    /// </summary>
    Unposted,

    /// <summary>
    /// The photo also disappears from its post.
    /// </summary>
    Posted,

    /// <summary>
    /// The photo is the last one of its post, which goes too.
    /// </summary>
    Last,
}
