using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// A photo cannot be posted: it is in a post already, belongs to someone else, could not be processed, or does not
/// exist. The answer does not tell which.
/// </summary>
public sealed class PhotosUnavailableException()
    : ConflictException("At least one of the photos cannot be posted."), ICodedException
{
    public string Code => "photos_unavailable";
}
