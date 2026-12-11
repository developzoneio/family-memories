using FamilyMemories.Domain.Access;

namespace FamilyMemories.UnitTests.Access;

public sealed class MemberTests
{
    private static readonly DateTimeOffset _now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
    private static readonly byte[] _firstLink = [1];
    private static readonly byte[] _secondLink = [2];

    [Fact]
    public void State_FollowsEnteringRevokingAndGivingAccessBack()
    {
        var person = Member.CreatePerson("Tester", _firstLink, _now);
        var id = person.Id;
        Assert.Equal(PersonState.NeverEntered, person.State);

        person.RecordEntry(_now);
        Assert.Equal(PersonState.Active, person.State);

        person.Revoke(_now);
        Assert.Equal(PersonState.Revoked, person.State);
        Assert.Null(person.LinkHash);

        person.ReplaceLink(_secondLink, _now);
        Assert.Equal(PersonState.NeverEntered, person.State);
        Assert.Equal(_secondLink, person.LinkHash);
        Assert.Equal(id, person.Id);
    }

    [Fact]
    public void CreatePerson_IsAMemberWithATrimmedName()
    {
        var person = Member.CreatePerson("  Tester ", _firstLink, _now);

        Assert.Equal("Tester", person.Name);
        Assert.Equal(MemberRole.Member, person.Role);
    }

    [Fact]
    public void CreateAdmin_HasATrimmedUsername()
    {
        var admin = Member.CreateAdmin("  tester ", "hash", _now);

        Assert.Equal("tester", admin.Username);
        Assert.Equal("tester", admin.Name);
        Assert.Equal(MemberRole.Admin, admin.Role);
    }

    [Fact]
    public void ReplaceCredentials_KeepsTheSameAdmin_AndEndsTheSessions()
    {
        var admin = Member.CreateAdmin("tester", "hash", _now);
        var id = admin.Id;
        var later = _now.AddSeconds(1);

        admin.ReplaceCredentials(" other ", "other hash", later);

        Assert.Equal(id, admin.Id);
        Assert.Equal("other", admin.Username);
        Assert.Equal("other", admin.Name);
        Assert.Equal("other hash", admin.PasswordHash);
        Assert.Equal(later, admin.AccessChangedAt);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("1234567890123456789012345678901234567890123456789012345678901")]
    public void Rename_EmptyOrTooLong_IsRefusedAndChangesNothing(string name)
    {
        var person = Member.CreatePerson("Tester", _firstLink, _now);

        Assert.Throws<InvalidNameException>(() => person.Rename(name));
        Assert.Equal("Tester", person.Name);
    }
}
