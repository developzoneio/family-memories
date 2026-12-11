using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Access;

/// <summary>
/// The member's access changed between reading and saving.
/// </summary>
public sealed class MemberChangedException() : ConflictException("The member was changed at the same moment.")
{
}
