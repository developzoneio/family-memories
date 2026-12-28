using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// The comment has no text, not counting spaces at its ends.
/// </summary>
public sealed class CommentEmptyException() : ValidationException("A comment needs a text."), ICodedException
{
    public string Code => "comment_empty";
}
