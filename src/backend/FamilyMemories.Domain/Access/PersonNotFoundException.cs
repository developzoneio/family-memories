using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Access;

public sealed class PersonNotFoundException(Guid id) : NotFoundException($"The person {id} does not exist.")
{
}
