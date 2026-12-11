namespace FamilyMemories.Api.Access;

/// <summary>
/// How often one address may try to get in (SPEC-004 plan DEC-404).
/// </summary>
public sealed class AttemptLimits
{
    public const string LINK_POLICY = "link";
    public const int LINK_ATTEMPTS = 10;

    /// <summary>
    /// The tests use a shorter time.
    /// </summary>
    public TimeSpan Window { get; init; } = TimeSpan.FromMinutes(1);
}
