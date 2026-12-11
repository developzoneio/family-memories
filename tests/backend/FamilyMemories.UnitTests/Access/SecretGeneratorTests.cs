using System.Buffers.Text;
using FamilyMemories.Domain.Access;

namespace FamilyMemories.UnitTests.Access;

public sealed class SecretGeneratorTests
{
    private readonly SecretGenerator _secrets = new();

    [Fact]
    public void CreateLinkCode_Has128RandomBits()
    {
        var code = _secrets.CreateLinkCode().Value;

        Assert.Equal(22, code.Length);
        Assert.Equal(16, Base64Url.DecodeFromChars(code).Length);
        Assert.NotEqual(code, _secrets.CreateLinkCode().Value);
    }

    [Fact]
    public void CreateSessionValue_Has256RandomBits()
    {
        Assert.Equal(32, Base64Url.DecodeFromChars(_secrets.CreateSessionValue().Value).Length);
    }

    [Fact]
    public void Hash_OfTheValue_IsTheStoredHashAndNotTheValue()
    {
        var secret = _secrets.CreateLinkCode();

        Assert.Equal(secret.Hash, _secrets.Hash(secret.Value));
        Assert.Equal(32, secret.Hash.Length);
    }
}
