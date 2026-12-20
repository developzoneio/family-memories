using FamilyMemories.Domain.Photos;
using FamilyMemories.Domain.Posts;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// A post as the family sees it.
/// </summary>
/// <param name="AuthorName">The current name, also of a person whose access was revoked (SPEC-007 FR-717).</param>
/// <param name="Photos">In the order in which they were chosen.</param>
public sealed record PostView(Post Post, string AuthorName, IReadOnlyList<Photo> Photos);
