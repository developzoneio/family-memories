using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Photos;

public sealed class PhotoMissingException()
    : ValidationException("The request must hold exactly one whole photo."), ICodedException
{
    public string Code => "photo_missing";
}
