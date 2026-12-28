using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// There is no such comment, or it was deleted, alone or with its post.
/// </summary>
public sealed class CommentNotFoundException(Guid id)
    : NotFoundException($"There is no comment {id}."), ICodedException
{
    public string Code => "comment_not_found";
}
