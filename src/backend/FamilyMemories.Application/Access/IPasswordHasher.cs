namespace FamilyMemories.Application.Access;

/// <summary>
/// The slow, one-way hash of the Admin's password (SPEC-004 plan DEC-402).
/// </summary>
public interface IPasswordHasher
{
    string Hash(string password);

    bool IsMatch(string passwordHash, string password);
}
