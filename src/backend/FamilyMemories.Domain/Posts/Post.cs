using FamilyMemories.Domain.Access;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// Photos that one person shows to the whole family (SPEC-007 plan §3). Its photos are linked by
/// <see cref="PostPhoto"/>.
/// </summary>
public sealed class Post
{
    public const int MAX_PHOTOS = 20;
    public const int MAX_CAPTION_LENGTH = 2_000;

    // Vietnam has no summer time (DEC-708)
    private static readonly TimeSpan _vietnam = TimeSpan.FromHours(7);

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
    /// <param name="date">The day the photos belong to, or <c>null</c> for the day of posting in Vietnam.</param>
    /// <exception cref="CaptionTooLongException">The caption has too many characters.</exception>
    /// <exception cref="DateInFutureException">The date has not begun in Vietnam.</exception>
    public static Post Create(Guid authorId, Guid requestId, DateOnly? date, string? caption, DateTimeOffset now)
    {
        var today = GetDayInVietnam(now);
        EnsureNotFuture(date, today);
        return new Post(
            Guid.CreateVersion7(now), authorId, requestId, now, date ?? today, NormalizeCaption(caption));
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

    /// <returns>The links that put these photos into the post, in this order.</returns>
    /// <exception cref="PostPhotosInvalidException">There are none, too many, or one of them twice.</exception>
    public IReadOnlyList<PostPhoto> LinkPhotos(IReadOnlyList<Guid> photoIds)
    {
        if (photoIds.Count is 0 or > MAX_PHOTOS || photoIds.Distinct().Count() != photoIds.Count)
        {
            throw new PostPhotosInvalidException();
        }

        return photoIds.Select((photoId, position) => new PostPhoto(photoId, Id, position)).ToList();
    }

    /// <returns>Whether this person may change the caption and the date (SPEC-007 FR-707; DEC-710).</returns>
    public bool CanBeChangedBy(Guid memberId)
    {
        return memberId == AuthorId;
    }

    /// <returns>Whether this person may delete the post (SPEC-007 FR-708; DEC-710).</returns>
    public bool CanBeDeletedBy(Guid memberId, MemberRole role)
    {
        return memberId == AuthorId || role == MemberRole.Admin;
    }

    /// <summary>
    /// Changes the caption and the date. Marks the post as edited only if one of them really changes (FR-707).
    /// </summary>
    /// <exception cref="PostForbiddenException">This person is not the author.</exception>
    /// <exception cref="CaptionTooLongException">The caption has too many characters.</exception>
    /// <exception cref="DateInFutureException">The date has not begun in Vietnam.</exception>
    public void Change(Guid memberId, DateOnly date, string? caption, DateTimeOffset now)
    {
        if (CanBeChangedBy(memberId) == false)
        {
            throw new PostForbiddenException(Id);
        }

        EnsureNotFuture(date, GetDayInVietnam(now));
        var normalized = NormalizeCaption(caption);
        if (date == Date && normalized == Caption)
        {
            return;
        }

        Date = date;
        Caption = normalized;
        EditedAt = now;
    }

    /// <summary>
    /// Refuses to delete the post unless this person may (FR-708). Its photos may go with it only when the Admin
    /// deletes a post of a person whose access was revoked.
    /// </summary>
    /// <exception cref="PostForbiddenException">
    /// This person may not delete the post, or may not delete its photos with it.
    /// </exception>
    /// <exception cref="AuthorHasAccessException">The photos should go too, but the author has access.</exception>
    public void EnsureDeletableBy(Guid memberId, MemberRole role, bool withPhotos, bool isAuthorRevoked)
    {
        if (CanBeDeletedBy(memberId, role) == false || (withPhotos == true && role != MemberRole.Admin))
        {
            throw new PostForbiddenException(Id);
        }

        if (withPhotos == true && isAuthorRevoked == false)
        {
            throw new AuthorHasAccessException(Id);
        }
    }

    /// <returns>
    /// Whether a request for this caption and date asks for this post. Without a date it asks for the day of posting,
    /// also when it is repeated on a later day.
    /// </returns>
    public bool IsAskedForBy(DateOnly? date, string? caption)
    {
        return Caption == NormalizeCaption(caption) && Date == (date ?? GetDayInVietnam(CreatedAt));
    }

    private static string? NormalizeCaption(string? caption)
    {
        var normalized = caption?.Clean();
        if (normalized?.Length > MAX_CAPTION_LENGTH)
        {
            throw new CaptionTooLongException();
        }

        return string.IsNullOrEmpty(normalized) == true ? null : normalized;
    }

    /// <exception cref="DateInFutureException">The date has not begun in Vietnam.</exception>
    private static void EnsureNotFuture(DateOnly? date, DateOnly today)
    {
        if (date > today)
        {
            throw new DateInFutureException();
        }
    }

    private static DateOnly GetDayInVietnam(DateTimeOffset time)
    {
        return DateOnly.FromDateTime(time.ToOffset(_vietnam).DateTime);
    }
}
