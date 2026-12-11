using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Access;

/// <summary>
/// The username or the password is wrong. Which one is deliberately not recorded (SPEC-004 FR-415).
/// </summary>
public sealed class SignInRefusedException() : UnauthorizedException("The username or the password is wrong.")
{
}
