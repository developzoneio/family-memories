using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// The comment has too many characters, not counting spaces at its ends.
/// </summary>
public sealed class CommentTooLongException()
    : ValidationException($"A comment can have at most {Comment.MAX_TEXT_LENGTH} characters."), ICodedException
{
    public string Code => "comment_too_long";
}
