namespace FamilyMemories.Application.Posts;

/// <summary>
/// One part of the timeline, newest date first.
/// </summary>
/// <param name="Next">Where the next part starts, or <c>null</c> if no post follows.</param>
public sealed record TimelinePage(IReadOnlyList<PostView> Posts, TimelineCursor? Next);
