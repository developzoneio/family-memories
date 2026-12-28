using FamilyMemories.Domain.Posts;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// The reactions in the database.
/// </summary>
public interface IReactionStore
{
    /// <summary>
    /// Saves the reaction, or gives the one that the person already has under this post the new kind. That one keeps
    /// its time. Waits for a deletion of the post.
    /// </summary>
    /// <returns>Whether the post exists and has photos.</returns>
    Task<bool> SetAsync(Reaction reaction, CancellationToken cancellationToken);

    /// <summary>
    /// Removes the reaction of this person, if there is one.
    /// </summary>
    Task RemoveAsync(Guid postId, Guid memberId, CancellationToken cancellationToken);

    /// <returns>
    /// All reactions to the post, in the order of the kinds and then oldest first, or <c>null</c> if the post does not
    /// exist or has no photos left.
    /// </returns>
    Task<IReadOnlyList<ReactionView>?> ListAsync(Guid postId, CancellationToken cancellationToken);
}
