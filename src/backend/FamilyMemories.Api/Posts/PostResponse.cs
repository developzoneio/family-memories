using FamilyMemories.Api.Photos;

namespace FamilyMemories.Api.Posts;

/// <param name="IsAuthorRevoked">
/// For the Admin only: whether the author's access was revoked. <c>null</c> for everyone else.
/// </param>
/// <param name="Reactions">How many people chose each kind, by its name. Kinds that nobody chose are left out.</param>
/// <param name="MyReaction">The kind that the person chose, or <c>null</c>.</param>
/// <param name="CanEdit">Whether the person may change the caption and the date (DEC-710).</param>
/// <param name="CanDelete">Whether the person may delete the post (DEC-710).</param>
public sealed record PostResponse(
    Guid Id,
    string Author,
    bool? IsAuthorRevoked,
    DateTimeOffset CreatedAt,
    DateOnly Date,
    string? Caption,
    bool IsEdited,
    IEnumerable<PhotoResponse> Photos,
    int CommentCount,
    IReadOnlyDictionary<string, int> Reactions,
    string? MyReaction,
    bool CanEdit,
    bool CanDelete);
