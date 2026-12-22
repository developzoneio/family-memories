using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// The photos chosen for a post are none, too many, or one of them twice.
/// </summary>
public sealed class PostPhotosInvalidException()
    : ValidationException($"A post must have 1 to {Post.MAX_PHOTOS} different photos."), ICodedException
{
    public string Code => "post_photos_invalid";
}
