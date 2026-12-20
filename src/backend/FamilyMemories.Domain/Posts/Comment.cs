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
    public static Comment Create(Guid postId, Guid authorId, Guid requestId, string text, DateTimeOffset now)
    {
        return new Comment(Guid.CreateVersion7(now), postId, authorId, requestId, now, text);
    }

    public Guid Id { get; private set; }

    public Guid PostId { get; private set; }

    public Guid AuthorId { get; private set; }

    public Guid RequestId { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public string Text { get; private set; }
}
