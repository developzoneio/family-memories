using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;

namespace FamilyMemories.Domain.Access;

/// <summary>
/// Creates the codes of personal links and the values of session cookies (SPEC-004 plan §3).
/// </summary>
public sealed class SecretGenerator
{
    public const int LINK_BYTES = 16;
    public const int SESSION_BYTES = 32;

    public Secret CreateLinkCode()
    {
        return Create(LINK_BYTES);
    }

    public Secret CreateSessionValue()
    {
        return Create(SESSION_BYTES);
    }

    /// <summary>
    /// A fast hash is enough, because the values are random: there is nothing to guess from it.
    /// </summary>
    public byte[] Hash(string value)
    {
        return SHA256.HashData(Encoding.UTF8.GetBytes(value));
    }

    private Secret Create(int byteCount)
    {
        var value = Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(byteCount));
        return new Secret(value, Hash(value));
    }
}
