namespace FamilyMemories.Api.Posts;

/// <param name="Comments">All comments of a post, oldest first.</param>
public sealed record CommentsResponse(IEnumerable<CommentResponse> Comments);
