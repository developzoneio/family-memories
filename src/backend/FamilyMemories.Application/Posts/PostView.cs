using FamilyMemories.Domain.Photos;
using FamilyMemories.Domain.Posts;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// A post as one person sees it.
/// </summary>
/// <param name="AuthorName">The current name, also of a person whose access was revoked (SPEC-007 FR-717).</param>
/// <param name="Photos">In the order in which they were chosen.</param>
/// <param name="Reactions">How many people chose each kind. Kinds that nobody chose are left out.</param>
/// <param name="MyReaction">The reaction of the person who sees the post, if any.</param>
public sealed record PostView(
    Post Post,
    string AuthorName,
    bool IsAuthorRevoked,
    IReadOnlyList<Photo> Photos,
    int CommentCount,
    IReadOnlyDictionary<ReactionKind, int> Reactions,
    ReactionKind? MyReaction);
