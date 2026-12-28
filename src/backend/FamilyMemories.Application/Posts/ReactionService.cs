using FamilyMemories.Domain.Posts;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// Sets, removes and reads reactions (SPEC-007 US-706; plan §5).
/// </summary>
public sealed class ReactionService(IReactionStore store, PostService posts, TimeProvider clock)
{
    /// <summary>
    /// Makes this the person's only reaction to the post (FR-714). The same one again changes nothing.
    /// </summary>
    /// <returns>The post with its new numbers.</returns>
    /// <exception cref="PostNotFoundException">There is no such post, or it has no photos left.</exception>
    public async Task<PostView> SetAsync(
        Guid postId, ReactionKind kind, Guid memberId, CancellationToken cancellationToken)
    {
        var reaction = new Reaction(postId, memberId, kind, clock.GetUtcNow());
        if (await store.SetAsync(reaction, cancellationToken) == false)
        {
            throw new PostNotFoundException(postId);
        }

        return await posts.GetAsync(postId, memberId, cancellationToken);
    }

    /// <summary>
    /// Removes the person's reaction to the post, if there is one (FR-714).
    /// </summary>
    /// <returns>The post with its new numbers.</returns>
    /// <exception cref="PostNotFoundException">There is no such post, or it has no photos left.</exception>
    public async Task<PostView> RemoveAsync(Guid postId, Guid memberId, CancellationToken cancellationToken)
    {
        await store.RemoveAsync(postId, memberId, cancellationToken);
        return await posts.GetAsync(postId, memberId, cancellationToken);
    }

    /// <summary>
    /// Who chose what, in the order of the kinds and then oldest first (FR-714).
    /// </summary>
    /// <exception cref="PostNotFoundException">There is no such post, or it has no photos left.</exception>
    public async Task<IReadOnlyList<ReactionView>> ListAsync(Guid postId, CancellationToken cancellationToken)
    {
        return await store.ListAsync(postId, cancellationToken) ?? throw new PostNotFoundException(postId);
    }
}
