namespace FamilyMemories.Domain.Posts;

/// <summary>
/// The rules for everything people write (SPEC-007 plan §4). A static class only because C# requires one for extension
/// methods (Backend Design CON-05).
/// </summary>
internal static class TextExtensions
{
    /// <returns>
    /// The text with every line break as <c>\n</c>, without spaces at its ends, and without NUL, which PostgreSQL
    /// cannot store.
    /// </returns>
    public static string Clean(this string text)
    {
        return text
            .Replace("\0", string.Empty, StringComparison.Ordinal)
            .ReplaceLineEndings("\n")
            .Trim();
    }
}
