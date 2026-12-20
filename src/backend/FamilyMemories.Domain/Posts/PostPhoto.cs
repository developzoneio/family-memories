namespace FamilyMemories.Domain.Posts;

/// <summary>
/// Puts a photo into a post. The photo is the key, so it is in one post at most (SPEC-007 plan DEC-701).
/// </summary>
/// <param name="position">The place among the photos of the post, in the order in which they were chosen.</param>
public sealed class PostPhoto(Guid photoId, Guid postId, int position)
{
    public Guid PhotoId { get; private set; } = photoId;

    public Guid PostId { get; private set; } = postId;

    public int Position { get; private set; } = position;
}
