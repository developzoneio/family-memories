using FamilyMemories.Domain.Posts;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// Makes and reads posts (SPEC-007 US-701, US-702; plan §5).
/// </summary>
public sealed class PostService(IPostStore store, TimeProvider clock)
{
    public const int PAGE_SIZE = 10;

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

    /// <exception cref="PostNotFoundException">There is no such post, or it has no photos left.</exception>
    public async Task<PostView> GetAsync(Guid id, Guid viewerId, CancellationToken cancellationToken)
    {
        return await store.FindAsync(id, viewerId, cancellationToken) ?? throw new PostNotFoundException(id);
    }
}
