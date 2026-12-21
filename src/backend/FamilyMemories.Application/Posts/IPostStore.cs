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
}
