using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Access;

public sealed class InvalidNameException()
    : ValidationException($"A name must have 1 to {Member.MAX_NAME_LENGTH} characters.")
{
}
