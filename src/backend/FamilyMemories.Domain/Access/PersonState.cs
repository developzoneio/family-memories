namespace FamilyMemories.Domain.Access;

/// <summary>
/// What the Admin sees about a person's access (SPEC-004 FR-404).
/// </summary>
public enum PersonState
{
    NeverEntered,
    Active,
    Revoked,
}
