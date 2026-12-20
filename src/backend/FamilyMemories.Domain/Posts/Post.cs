namespace FamilyMemories.Domain.Posts;

/// <summary>
/// Photos that one person shows to the whole family (SPEC-007 plan §3). Its photos are linked by
/// <see cref="PostPhoto"/>.
/// </summary>
public sealed class Post
{
    public const int MAX_PHOTOS = 20;
    public const int MAX_CAPTION_LENGTH = 2_000;

    private Post(
        Guid id, Guid authorId, Guid requestId, DateTimeOffset createdAt, DateOnly date, string? caption)
    {
        Id = id;
        AuthorId = authorId;
        RequestId = requestId;
        CreatedAt = createdAt;
        Date = date;
        Caption = caption;
    }

    /// <param name="requestId">From the page. The same one again means the same post (DEC-705).</param>
    public static Post Create(Guid authorId, Guid requestId, DateOnly? date, string? caption, DateTimeOffset now)
    {
        var day = date ?? DateOnly.FromDateTime(now.UtcDateTime);
        return new Post(Guid.CreateVersion7(now), authorId, requestId, now, day, caption);
    }

    public Guid Id { get; private set; }

    public Guid AuthorId { get; private set; }

    public Guid RequestId { get; private set; }

    /// <summary>
    /// The time of posting, which orders Home.
    /// </summary>
    public DateTimeOffset CreatedAt { get; private set; }

    /// <summary>
    /// The day the photos belong to, which orders the timeline.
    /// </summary>
    public DateOnly Date { get; private set; }

    public string? Caption { get; private set; }

    /// <summary>
    /// When the caption or the date was last changed. Empty if never.
    /// </summary>
    public DateTimeOffset? EditedAt { get; private set; }

    public IReadOnlyList<PostPhoto> LinkPhotos(IReadOnlyList<Guid> photoIds)
    {
        return photoIds.Select((photoId, position) => new PostPhoto(photoId, Id, position)).ToList();
    }
}
