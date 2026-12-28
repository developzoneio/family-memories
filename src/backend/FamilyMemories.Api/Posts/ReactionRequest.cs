namespace FamilyMemories.Api.Posts;

/// <param name="Kind">The name of the reaction that should be there: <c>heart</c>, <c>like</c>, ...</param>
public sealed record ReactionRequest(string? Kind);
