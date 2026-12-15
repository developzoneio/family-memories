namespace FamilyMemories.Domain.Errors;

/// <summary>
/// The request holds a kind of file that is not accepted. The API answers 415 (Backend Design ERR-02).
/// </summary>
public abstract class UnsupportedTypeException(string message) : Exception(message)
{
}
