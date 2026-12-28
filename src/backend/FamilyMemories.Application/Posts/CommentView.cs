using FamilyMemories.Domain.Posts;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// A comment and who wrote it.
/// </summary>
/// <param name="AuthorName">The current name, also of a person whose access was revoked (SPEC-007 FR-717).</param>
public sealed record CommentView(Comment Comment, string AuthorName);
