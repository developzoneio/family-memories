namespace FamilyMemories.Domain.Errors;

/// <summary>
/// The server has too little space left to accept the request. The API answers 507 (Backend Design ERR-02).
/// </summary>
public abstract class InsufficientStorageException(string message) : Exception(message)
{
}
