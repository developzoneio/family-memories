using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Photos;

public sealed class UnsupportedPhotoException()
    : UnsupportedTypeException("Only JPEG, PNG and HEIC photos are accepted."), ICodedException
{
    public string Code => "photo_format_unsupported";
}
