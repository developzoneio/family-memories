using FamilyMemories.Domain.Posts;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// Makes posts (SPEC-007 US-701; plan §5).
/// </summary>
public sealed class PostService(IPostStore store, TimeProvider clock)
{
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
            return await FindAsync(post.Id, cancellationToken);
        }

        // Nobody may believe that a changed caption was saved
        var (existing, existingPhotoIds) = earlier.Value;
        if (existing.IsAskedForBy(date, caption) == false || existingPhotoIds.SequenceEqual(photoIds) == false)
        {
            throw new RequestReusedException(existing.Id);
        }

        return await FindAsync(existing.Id, cancellationToken);
    }

    private async Task<PostView> FindAsync(Guid id, CancellationToken cancellationToken)
    {
        return await store.FindAsync(id, cancellationToken) ?? throw new PostNotFoundException(id);
    }
}
