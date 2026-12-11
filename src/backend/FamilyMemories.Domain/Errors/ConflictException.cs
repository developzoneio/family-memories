namespace FamilyMemories.Domain.Errors;

/// <summary>
/// Something changed at the same moment, so the request was not carried out. The API answers 409 (Backend Design
/// ERR-02).
/// </summary>
public abstract class ConflictException(string message) : Exception(message)
{
}
