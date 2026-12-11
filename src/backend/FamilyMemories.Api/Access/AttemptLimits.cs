namespace FamilyMemories.Api.Access;

/// <summary>
/// How often someone may try to get in (SPEC-004 plan DEC-404).
/// </summary>
public sealed class AttemptLimits
{
    public const string LINK_POLICY = "link";
    public const int LINK_ATTEMPTS = 10;

    public const string ADMIN_POLICY = "admin";
    public const int ADMIN_ATTEMPTS = 5;
    public const int ADMIN_ATTEMPTS_IN_TOTAL = 30;

    /// <summary>
    /// The tests use a shorter time.
    /// </summary>
    public TimeSpan Window { get; init; } = TimeSpan.FromMinutes(1);
}
