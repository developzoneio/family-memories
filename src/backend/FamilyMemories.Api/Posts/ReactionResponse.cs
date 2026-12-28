namespace FamilyMemories.Api.Posts;

/// <param name="Name">The name of the person.</param>
/// <param name="Kind">The name of the reaction: <c>heart</c>, <c>like</c>, ...</param>
public sealed record ReactionResponse(string Name, string Kind);
