using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Photos;

public sealed class PhotoTooLargeException()
    : TooLargeException($"A photo may have at most {PhotoLimits.MAX_BYTES} bytes."), ICodedException
{
    public string Code => "photo_too_large";
}
