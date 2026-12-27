using FamilyMemories.Domain.Photos;
using FamilyMemories.Domain.Posts;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// The posts in the database.
/// </summary>
public interface IPostStore
{
    /// <summary>
    /// Saves the post and its photos, both or neither. Saves nothing if its author already used its request ID, also
    /// when that happens at the same moment.
    /// </summary>
    /// <returns><c>null</c> once it is saved, or the post that the request ID already made, with its photos.</returns>
    /// <exception cref="PhotosUnavailableException">
    /// One of the photos is in a post, belongs to someone else, has failed, or does not exist.
    /// </exception>
    Task<(Post Post, IReadOnlyList<Guid> PhotoIds)?> AddAsync(
        Post post, IReadOnlyList<PostPhoto> photos, CancellationToken cancellationToken);

    /// <param name="viewerId">The person who sees the post, for their own reaction.</param>
    /// <returns>The post, or <c>null</c> if it does not exist or has no photos left.</returns>
    Task<PostView?> FindAsync(Guid id, Guid viewerId, CancellationToken cancellationToken);

    /// <summary>
    /// Posts with photos, newest first by the time of posting. A post made or deleted meanwhile does not move the
    /// others (DEC-704). Reads the same number of queries for any number of posts.
    /// </summary>
    /// <param name="after">Where the list continues, or <c>null</c> for the newest posts.</param>
    /// <param name="viewerId">The person who sees the posts, for their own reactions.</param>
    Task<IReadOnlyList<PostView>> ListAsync(
        PostCursor? after, int count, Guid viewerId, CancellationToken cancellationToken);

    /// <summary>
    /// Posts with photos, newest date first, and for one date the last made first (DEC-706). A post made or deleted
    /// meanwhile does not move the others (DEC-704). Reads the same number of queries for any number of posts.
    /// </summary>
    /// <param name="month">The list starts at the last day of this month, or <c>null</c> for the newest posts.</param>
    /// <param name="after">Where the list continues, or <c>null</c> at its start. Both limits apply.</param>
    /// <param name="viewerId">The person who sees the posts, for their own reactions.</param>
    Task<IReadOnlyList<PostView>> ListByDateAsync(
        TimelineMonth? month, TimelineCursor? after, int count, Guid viewerId, CancellationToken cancellationToken);

    /// <summary>
    /// The months of the posts that have photos, newest first, each once. Counted in the database.
    /// </summary>
    Task<IReadOnlyList<TimelineMonth>> ListMonthsAsync(CancellationToken cancellationToken);

    /// <summary>
    /// Changes the post while nobody else can change or delete it, and saves the change unless it throws.
    /// </summary>
    /// <returns>Whether the post exists and has photos.</returns>
    Task<bool> ChangeAsync(Guid id, Action<Post> change, CancellationToken cancellationToken);

    /// <summary>
    /// Deletes the post with its comments and reactions, while nobody else can change it. It cannot be cancelled,
    /// because the files of deleted photos are deleted next.
    /// </summary>
    /// <param name="ensure">
    /// Throws unless the post may be deleted. It gets the post and whether its author's access is revoked, which
    /// cannot change until the deletion is saved.
    /// </param>
    /// <param name="withPhotos">Whether the rows of its photos go too.</param>
    /// <returns>The photos deleted with it, or <c>null</c> if the post does not exist or has no photos.</returns>
    Task<IReadOnlyList<Photo>?> DeleteAsync(Guid id, Action<Post, bool> ensure, bool withPhotos);
}
