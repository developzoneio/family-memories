namespace FamilyMemories.Domain.Errors;

/// <summary>
/// What the request names does not exist. The API answers 404 (Backend Design ERR-02).
/// </summary>
public abstract class NotFoundException(string message) : Exception(message)
{
}
