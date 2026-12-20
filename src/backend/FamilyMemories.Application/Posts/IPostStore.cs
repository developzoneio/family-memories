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

    Task<PostView?> FindAsync(Guid id, CancellationToken cancellationToken);
}
