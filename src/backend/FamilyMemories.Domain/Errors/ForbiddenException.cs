namespace FamilyMemories.Domain.Errors;

/// <summary>
/// The person may see what they asked to change, but may not change it. The API answers 403 (SPEC-007 plan §5).
/// </summary>
public abstract class ForbiddenException(string message) : Exception(message)
{
}
