using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Photos;

/// <summary>
/// The warning that the person saw before deleting the photo is no longer true, for example because another photo of
/// its post was deleted meanwhile (SPEC-007 FR-709).
/// </summary>
public sealed class PhotoChangedException(Guid id)
    : ConflictException($"Photo {id} is no longer as the warning said."), ICodedException
{
    public string Code => "photo_changed";
}
