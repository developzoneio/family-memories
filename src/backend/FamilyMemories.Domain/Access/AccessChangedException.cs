using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Access;

/// <summary>
/// The person's link, or the Admin's password, was replaced or revoked at the very moment they were entering.
/// </summary>
public sealed class AccessChangedException() : UnauthorizedException("The access changed while entering.")
{
}
