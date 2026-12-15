namespace FamilyMemories.Domain.Photos;

/// <summary>
/// Whether the renditions of a photo exist (SPEC-005 plan §3).
/// </summary>
public enum PhotoState
{
    Processing,
    Ready,
    Failed,
}
