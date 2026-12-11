namespace FamilyMemories.Domain.Errors;

/// <summary>
/// The person is not allowed in. The API answers 401 without saying why (Backend Design ERR-02).
/// </summary>
public abstract class UnauthorizedException(string message) : Exception(message)
{
}
