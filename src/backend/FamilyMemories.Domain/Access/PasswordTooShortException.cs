using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Access;

public sealed class PasswordTooShortException()
    : ValidationException($"The password must have at least {Member.MIN_PASSWORD_LENGTH} characters.")
{
}
