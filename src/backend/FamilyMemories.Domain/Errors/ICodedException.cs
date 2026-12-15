namespace FamilyMemories.Domain.Errors;

/// <summary>
/// An exception with a code that the page can translate. The API adds it to its answer.
/// </summary>
public interface ICodedException
{
    string Code { get; }
}
