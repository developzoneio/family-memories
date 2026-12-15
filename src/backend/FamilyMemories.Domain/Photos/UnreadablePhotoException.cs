using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Photos;

/// <param name="reason">What is wrong. For the maintainer only, never for a log or an answer.</param>
public sealed class UnreadablePhotoException(string reason)
    : UnprocessableException("The photo cannot be read."), ICodedException
{
    public string Code => "photo_unreadable";

    public string Reason { get; } = reason;
}
