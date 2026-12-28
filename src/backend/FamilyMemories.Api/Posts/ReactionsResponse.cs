namespace FamilyMemories.Api.Posts;

/// <param name="Reactions">Who chose what, in the order of the five reactions and then oldest first.</param>
public sealed record ReactionsResponse(IEnumerable<ReactionResponse> Reactions);
