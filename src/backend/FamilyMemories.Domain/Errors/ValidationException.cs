namespace FamilyMemories.Domain.Errors;

/// <summary>
/// A value breaks a rule. The API answers 400 (Backend Design ERR-02).
/// </summary>
public abstract class ValidationException(string message) : Exception(message)
{
}
