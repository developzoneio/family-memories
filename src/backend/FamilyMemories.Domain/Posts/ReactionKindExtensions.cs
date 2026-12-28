namespace FamilyMemories.Domain.Posts;

/// <summary>
/// The names of the reactions, as in the database and the API: <c>heart</c>, <c>like</c>, ... (SPEC-007 plan §3). A
/// static class only because C# requires one for extension methods (Backend Design CON-05).
/// </summary>
public static class ReactionKindExtensions
{
    public static string ToName(this ReactionKind kind)
    {
        return string.Empty;
    }

    /// <exception cref="ReactionUnknownException">It is not exactly the name of a reaction.</exception>
    public static ReactionKind ToReactionKind(this string? name)
    {
        return default;
    }
}
