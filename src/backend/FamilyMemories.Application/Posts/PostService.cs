using FamilyMemories.Application.Access;
using FamilyMemories.Application.Photos;
using FamilyMemories.Domain.Posts;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// Makes, reads, changes and deletes posts (SPEC-007 US-701 … US-703, US-707; plan §5).
/// </summary>
public sealed class PostService(IPhotoStorage storage, IPostStore store, TimeProvider clock)
{
    public const int PAGE_SIZE = 10;
    public const int TIMELINE_PAGE_SIZE = 20;

    /// <summary>
    /// Makes a post, once for each request ID of a person: a repeated request gets the post that exists (DEC-705).
    /// </summary>
    /// <param name="date">The day the photos belong to, or <c>null</c> for the day of posting in Vietnam.</param>
    /// <exception cref="PostPhotosInvalidException">There are no photos, too many, or one of them twice.</exception>
    /// <exception cref="CaptionTooLongException">The caption has too many characters.</exception>
    /// <exception cref="DateInFutureException">The date has not begun in Vietnam.</exception>
    /// <exception cref="PhotosUnavailableException">One of the photos cannot be posted by this person.</exception>
    /// <exception cref="RequestReusedException">The request ID already made a post with other content.</exception>
    public async Task<PostView> AddAsync(
        Guid requestId, IReadOnlyList<Guid> photoIds, DateOnly? date, string? caption, Guid authorId,
        CancellationToken cancellationToken)
    {
        var post = Post.Create(authorId, requestId, date, caption, clock.GetUtcNow());
        var earlier = await store.AddAsync(post, post.LinkPhotos(photoIds), cancellationToken);
        if (earlier is null)
        {
            return await GetAsync(post.Id, authorId, cancellationToken);
        }

        // Nobody may believe that a changed caption was saved
        var (existing, existingPhotoIds) = earlier.Value;
        if (existing.IsAskedForBy(date, caption) == false || existingPhotoIds.SequenceEqual(photoIds) == false)
        {
            throw new RequestReusedException(existing.Id);
        }

        return await GetAsync(existing.Id, authorId, cancellationToken);
    }

    /// <summary>
    /// The posts of the whole family, newest first by the time of posting (FR-705; DEC-704).
    /// </summary>
    /// <param name="after">Where the list continues, or <c>null</c> for the newest posts.</param>
    public async Task<PostPage> ListAsync(PostCursor? after, Guid viewerId, CancellationToken cancellationToken)
    {
        // One more than shown says whether more follow
        var posts = await store.ListAsync(after, PAGE_SIZE + 1, viewerId, cancellationToken);
        if (posts.Count <= PAGE_SIZE)
        {
            return new PostPage(posts, Next: null);
        }

        var shown = posts.Take(PAGE_SIZE).ToList();
        var last = shown[^1].Post;
        return new PostPage(shown, new PostCursor(last.CreatedAt, last.Id));
    }

    /// <summary>
    /// The posts of the whole family, newest date first (FR-711; DEC-706).
    /// </summary>
    /// <param name="month">The list starts at the last day of this month, or <c>null</c> for the newest posts.</param>
    /// <param name="after">Where the list continues, or <c>null</c> at its start. Both limits apply.</param>
    public async Task<TimelinePage> ListTimelineAsync(
        TimelineMonth? month, TimelineCursor? after, Guid viewerId, CancellationToken cancellationToken)
    {
        // One more than shown says whether more follow
        var posts = await store.ListByDateAsync(month, after, TIMELINE_PAGE_SIZE + 1, viewerId, cancellationToken);
        if (posts.Count <= TIMELINE_PAGE_SIZE)
        {
            return new TimelinePage(posts, Next: null);
        }

        var shown = posts.Take(TIMELINE_PAGE_SIZE).ToList();
        var last = shown[^1].Post;
        return new TimelinePage(shown, new TimelineCursor(last.Date, last.Id));
    }

    /// <summary>
    /// The months that have photos, newest first (FR-711; DEC-706).
    /// </summary>
    public Task<IReadOnlyList<TimelineMonth>> ListMonthsAsync(CancellationToken cancellationToken)
    {
        return store.ListMonthsAsync(cancellationToken);
    }

    /// <summary>
    /// Changes the caption and the date (FR-707).
    /// </summary>
    /// <exception cref="PostNotFoundException">There is no such post, or it has no photos left.</exception>
    /// <exception cref="PostForbiddenException">This person is not the author.</exception>
    /// <exception cref="CaptionTooLongException">The caption has too many characters.</exception>
    /// <exception cref="DateInFutureException">The date has not begun in Vietnam.</exception>
    public async Task<PostView> ChangeAsync(
        Guid id, DateOnly date, string? caption, CurrentMember member, CancellationToken cancellationToken)
    {
        var isFound = await store.ChangeAsync(
            id, post => post.Change(member.Id, date, caption, clock.GetUtcNow()), cancellationToken);
        if (isFound == false)
        {
            throw new PostNotFoundException(id);
        }

        return await GetAsync(id, member.Id, cancellationToken);
    }

    /// <summary>
    /// Deletes the post with its comments and reactions. Its photos stay for their uploader, unless the Admin deletes
    /// them with the post of a person whose access was revoked (FR-708).
    /// </summary>
    /// <exception cref="PostNotFoundException">There is no such post, or it has no photos left.</exception>
    /// <exception cref="PostForbiddenException">This person may not delete it, or not with its photos.</exception>
    /// <exception cref="AuthorHasAccessException">The photos should go too, but the author has access.</exception>
    public async Task DeleteAsync(Guid id, CurrentMember member, bool withPhotos)
    {
        var deletedPhotos = await store.DeleteAsync(
            id,
            (post, isAuthorRevoked) => post.EnsureDeletableBy(member.Id, member.Role, withPhotos, isAuthorRevoked),
            withPhotos);
        if (deletedPhotos is null)
        {
            throw new PostNotFoundException(id);
        }

        // In this order, as for one photo: a photo in the database always has its original
        foreach (var photo in deletedPhotos)
        {
            storage.Delete(photo);
        }
    }

    /// <exception cref="PostNotFoundException">There is no such post, or it has no photos left.</exception>
    public async Task<PostView> GetAsync(Guid id, Guid viewerId, CancellationToken cancellationToken)
    {
        return await store.FindAsync(id, viewerId, cancellationToken) ?? throw new PostNotFoundException(id);
    }
}
