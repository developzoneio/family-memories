using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Photos;

/// <summary>
/// There is no such photo, or it is not this person's to change: the answer does not tell which.
/// </summary>
public sealed class PhotoNotFoundException(Guid id) : NotFoundException($"There is no photo {id}.")
{
}
