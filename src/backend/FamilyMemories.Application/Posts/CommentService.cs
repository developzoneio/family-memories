using FamilyMemories.Application.Access;
using FamilyMemories.Domain.Posts;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// Writes, reads and deletes comments (SPEC-007 US-705, US-707; plan §5).
/// </summary>
public sealed class CommentService(ICommentStore store, TimeProvider clock)
{
    /// <summary>
    /// Writes a comment, once for each request ID of a person: a repeated request gets the comment that exists
    /// (DEC-705).
    /// </summary>
    /// <exception cref="CommentEmptyException">Nothing is left of the text.</exception>
    /// <exception cref="CommentTooLongException">The text has too many characters.</exception>
    /// <exception cref="PostNotFoundException">There is no such post, or it has no photos left.</exception>
    /// <exception cref="RequestReusedException">
    /// The request ID already made a comment with another text or under another post.
    /// </exception>
    /// <exception cref="CommentNotFoundException">The comment was deleted again at the same moment.</exception>
    public async Task<CommentView> AddAsync(
        Guid postId, Guid requestId, string? text, Guid authorId, CancellationToken cancellationToken)
    {
        var comment = Comment.Create(postId, authorId, requestId, text, clock.GetUtcNow());
        var saved = await store.AddAsync(comment, cancellationToken) ?? throw new PostNotFoundException(postId);
        if (saved.IsAskedForBy(postId, text) == false)
        {
            throw new RequestReusedException(saved.Id);
        }

        return await GetAsync(saved.Id, cancellationToken);
    }

    /// <summary>
    /// All comments of the post, oldest first (FR-712).
    /// </summary>
    /// <exception cref="PostNotFoundException">There is no such post, or it has no photos left.</exception>
    public async Task<IReadOnlyList<CommentView>> ListAsync(Guid postId, CancellationToken cancellationToken)
    {
        return await store.ListAsync(postId, cancellationToken) ?? throw new PostNotFoundException(postId);
    }

    /// <summary>
    /// Deletes the comment for good (FR-713).
    /// </summary>
    /// <exception cref="CommentNotFoundException">There is no such comment.</exception>
    /// <exception cref="CommentForbiddenException">This person neither wrote it nor is the Admin.</exception>
    public async Task DeleteAsync(Guid id, CurrentMember member, CancellationToken cancellationToken)
    {
        // Who wrote a comment never changes, so nothing has to be locked between the two steps
        var view = await GetAsync(id, cancellationToken);
        view.Comment.EnsureDeletableBy(member.Id, member.Role);
        if (await store.DeleteAsync(id, cancellationToken) == false)
        {
            throw new CommentNotFoundException(id);
        }
    }

    private async Task<CommentView> GetAsync(Guid id, CancellationToken cancellationToken)
    {
        return await store.FindAsync(id, cancellationToken) ?? throw new CommentNotFoundException(id);
    }
}
