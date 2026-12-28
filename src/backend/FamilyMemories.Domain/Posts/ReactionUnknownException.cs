using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// The reaction is none of the five.
/// </summary>
public sealed class ReactionUnknownException()
    : ValidationException("There is no such reaction."), ICodedException
{
    public string Code => "reaction_unknown";
}
