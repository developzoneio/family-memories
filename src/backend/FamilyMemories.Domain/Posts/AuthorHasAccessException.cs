using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// The photos of a post may be deleted with it only while its author's access is revoked, and the author has access
/// (SPEC-007 FR-708).
/// </summary>
public sealed class AuthorHasAccessException(Guid postId)
    : ConflictException($"The author of post {postId} has access, so its photos stay."), ICodedException
{
    public string Code => "author_has_access";
}
