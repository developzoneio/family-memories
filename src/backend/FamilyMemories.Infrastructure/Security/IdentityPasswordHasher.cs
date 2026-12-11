using FamilyMemories.Application.Access;
using Microsoft.AspNetCore.Identity;

namespace FamilyMemories.Infrastructure.Security;

/// <summary>
/// The password hash of ASP.NET Core Identity, the only part of it that is used (SPEC-004 plan DEC-402).
/// </summary>
public sealed class IdentityPasswordHasher : IPasswordHasher
{
    // It asks for a user only to let other implementations use one
    private readonly PasswordHasher<object> _hasher = new();

    public string Hash(string password)
    {
        return _hasher.HashPassword(this, password);
    }

    public bool IsMatch(string passwordHash, string password)
    {
        return _hasher.VerifyHashedPassword(this, passwordHash, password) != PasswordVerificationResult.Failed;
    }
}
