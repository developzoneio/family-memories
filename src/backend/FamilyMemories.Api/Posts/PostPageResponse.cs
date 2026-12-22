namespace FamilyMemories.Api.Posts;

/// <param name="Next">The value of <c>after</c> for the next part, or <c>null</c> if no post follows.</param>
public sealed record PostPageResponse(IEnumerable<PostResponse> Posts, string? Next);
