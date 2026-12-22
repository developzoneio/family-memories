using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// The caption has too many characters, not counting spaces at its ends.
/// </summary>
public sealed class CaptionTooLongException()
    : ValidationException($"A caption can have at most {Post.MAX_CAPTION_LENGTH} characters."), ICodedException
{
    public string Code => "caption_too_long";
}
