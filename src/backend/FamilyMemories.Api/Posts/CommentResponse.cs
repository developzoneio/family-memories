namespace FamilyMemories.Api.Posts;

/// <param name="CanDelete">Whether the person may delete the comment (SPEC-007 plan DEC-710).</param>
public sealed record CommentResponse(
    Guid Id, string Author, DateTimeOffset CreatedAt, string Text, bool CanDelete);
