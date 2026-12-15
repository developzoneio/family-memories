namespace FamilyMemories.Domain.Errors;

/// <summary>
/// The request holds the right kind of file, but its content cannot be used. The API answers 422 (Backend Design
/// ERR-02).
/// </summary>
public abstract class UnprocessableException(string message) : Exception(message)
{
}
