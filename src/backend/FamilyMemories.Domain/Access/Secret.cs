namespace FamilyMemories.Domain.Access;

/// <summary>
/// A new random value, given once to the person who uses it, and its hash, the only part that is stored
/// (SPEC-004 NFR-402).
/// </summary>
public sealed class Secret(string value, byte[] hash)
{
    public string Value { get; } = value;

    public byte[] Hash { get; } = hash;
}
