using FamilyMemories.Application.Access;

namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// A fast stand-in for the slow password hash, which counts how often it is used.
/// </summary>
public sealed class FakePasswordHasher : IPasswordHasher
{
    private int _useCount;

    public int UseCount => _useCount;

    public string Hash(string password)
    {
        Interlocked.Increment(ref _useCount);
        return $"hash of {password}";
    }

    public bool IsMatch(string passwordHash, string password)
    {
        return Hash(password) == passwordHash;
    }
}
