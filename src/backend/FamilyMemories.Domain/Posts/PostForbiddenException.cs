using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// The person sees the post, but may not change or delete it in this way (SPEC-007 FR-707, FR-708).
/// </summary>
public sealed class PostForbiddenException(Guid postId)
    : ForbiddenException($"This person may not do that to post {postId}.")
{
}
