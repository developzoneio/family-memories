using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Photos;

/// <param name="reason">What the image library said. For the maintainer only, never for a log or an answer.</param>
public sealed class UnreadablePhotoException(string reason) : ValidationException("The photo cannot be read.")
{
    public string Reason { get; } = reason;
}
