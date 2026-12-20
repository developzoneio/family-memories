namespace FamilyMemories.Domain.Posts;

/// <summary>
/// What one person feels about a post. The post and the person are the key, so there is one at most (SPEC-007 FR-714).
/// </summary>
public sealed class Reaction(Guid postId, Guid memberId, ReactionKind kind, DateTimeOffset createdAt)
{
    public Guid PostId { get; private set; } = postId;

    public Guid MemberId { get; private set; } = memberId;

    public ReactionKind Kind { get; private set; } = kind;

    public DateTimeOffset CreatedAt { get; private set; } = createdAt;
}
