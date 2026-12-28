using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// The person sees the comment, but may not delete it (SPEC-007 FR-713).
/// </summary>
public sealed class CommentForbiddenException(Guid commentId)
    : ForbiddenException($"This person may not delete comment {commentId}.")
{
}
