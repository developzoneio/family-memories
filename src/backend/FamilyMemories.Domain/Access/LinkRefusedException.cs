using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Access;

/// <summary>
/// The code is unknown, replaced or revoked. Which one is deliberately not recorded (SPEC-004 FR-413).
/// </summary>
public sealed class LinkRefusedException() : UnauthorizedException("The link does not work.")
{
}
