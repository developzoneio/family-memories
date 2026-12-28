using FamilyMemories.Domain.Access;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// What one person wrote under a post (SPEC-007 plan §3). It is never changed, only deleted.
/// </summary>
public sealed class Comment
{
    public const int MAX_TEXT_LENGTH = 1_000;

    private Comment(Guid id, Guid postId, Guid authorId, Guid requestId, DateTimeOffset createdAt, string text)
    {
        Id = id;
        PostId = postId;
        AuthorId = authorId;
        RequestId = requestId;
        CreatedAt = createdAt;
        Text = text;
    }

    /// <param name="requestId">From the page. The same one again means the same comment (DEC-705).</param>
    public static Comment Create(Guid postId, Guid authorId, Guid requestId, string? text, DateTimeOffset now)
    {
        return new Comment(Guid.CreateVersion7(now), postId, authorId, requestId, now, text ?? string.Empty);
    }

    public Guid Id { get; private set; }

    public Guid PostId { get; private set; }

    public Guid AuthorId { get; private set; }

    public Guid RequestId { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public string Text { get; private set; }

    /// <returns>Whether this person may delete the comment (SPEC-007 FR-713; DEC-710).</returns>
    public bool CanBeDeletedBy(Guid memberId, MemberRole role)
    {
        return false;
    }

    /// <exception cref="CommentForbiddenException">This person may not delete the comment.</exception>
    public void EnsureDeletableBy(Guid memberId, MemberRole role)
    {
    }

    /// <returns>Whether a request for this text under this post asks for this comment.</returns>
    public bool IsAskedForBy(Guid postId, string? text)
    {
        return false;
    }
}
