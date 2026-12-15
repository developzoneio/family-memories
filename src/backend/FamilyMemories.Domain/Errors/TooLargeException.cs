namespace FamilyMemories.Domain.Errors;

/// <summary>
/// The request holds more than is accepted. The API answers 413 (Backend Design ERR-02).
/// </summary>
public abstract class TooLargeException(string message) : Exception(message)
{
}
