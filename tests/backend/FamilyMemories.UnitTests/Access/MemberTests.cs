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
