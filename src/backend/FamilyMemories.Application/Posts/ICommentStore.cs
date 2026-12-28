using FamilyMemories.Domain.Posts;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// The comments in the database.
/// </summary>
public interface ICommentStore
{
    /// <summary>
    /// Saves the comment. Saves nothing if its author already used its request ID, also when that happens at the same
    /// moment. Waits for a deletion of the post.
    /// </summary>
    /// <returns>
    /// The comment that the request ID made, now or earlier, or <c>null</c> if the post does not exist or has no photos
    /// left.
    /// </returns>
    Task<Comment?> AddAsync(Comment comment, CancellationToken cancellationToken);

    /// <returns>The comment, or <c>null</c> if it does not exist.</returns>
    Task<CommentView?> FindAsync(Guid id, CancellationToken cancellationToken);

    /// <returns>
    /// All comments of the post, oldest first, or <c>null</c> if the post does not exist or has no photos left.
    /// </returns>
    Task<IReadOnlyList<CommentView>?> ListAsync(Guid postId, CancellationToken cancellationToken);

    /// <returns>Whether the comment existed.</returns>
    Task<bool> DeleteAsync(Guid id, CancellationToken cancellationToken);
}
