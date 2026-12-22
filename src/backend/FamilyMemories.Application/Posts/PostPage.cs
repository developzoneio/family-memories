namespace FamilyMemories.Application.Posts;

/// <summary>
/// One part of the list of posts, newest first.
/// </summary>
/// <param name="Next">Where the next part starts, or <c>null</c> if no post follows.</param>
public sealed record PostPage(IReadOnlyList<PostView> Posts, PostCursor? Next);
