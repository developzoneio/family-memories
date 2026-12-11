using FamilyMemories.Domain.Access;

namespace FamilyMemories.UnitTests.Access;

public sealed class SessionTests
{
    private static readonly DateTimeOffset _now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
    private static readonly TimeSpan _moment = TimeSpan.FromSeconds(1);
    private static readonly byte[] _hash = [1];

    private readonly Member _person = Member.CreatePerson("Tester", _hash, _now);
    private readonly Member _admin = Member.CreateAdmin("tester", "hash", _now);

    [Fact]
    public void IsValidFor_Person_Lasts90Days()
    {
        var session = Session.Start(_person, _hash, _now);

        Assert.True(session.IsValidFor(_person, _now + TimeSpan.FromDays(90) - _moment));
        Assert.False(session.IsValidFor(_person, _now + TimeSpan.FromDays(90)));
    }

    [Fact]
    public void IsValidFor_Admin_Lasts7Days()
    {
        var session = Session.Start(_admin, _hash, _now);

        Assert.True(session.IsValidFor(_admin, _now + TimeSpan.FromDays(7) - _moment));
        Assert.False(session.IsValidFor(_admin, _now + TimeSpan.FromDays(7)));
    }

    [Fact]
    public void IsValidFor_AfterRevoking_IsFalse()
    {
        var session = Session.Start(_person, _hash, _now);

        _person.Revoke(_now + _moment);

        Assert.False(session.IsValidFor(_person, _now + _moment));
    }

    [Fact]
    public void IsValidFor_AfterReplacingTheLink_OnlyNewSessionsCount()
    {
        var before = Session.Start(_person, _hash, _now);

        _person.ReplaceLink([2], _now + _moment);
        var after = Session.Start(_person, _hash, _now + _moment);

        Assert.False(before.IsValidFor(_person, _now + _moment));
        Assert.True(after.IsValidFor(_person, _now + _moment));
    }

    [Fact]
    public void IsUseRecordingDue_AfterFiveMinutes()
    {
        var session = Session.Start(_person, _hash, _now);

        Assert.False(session.IsUseRecordingDue(_now + TimeSpan.FromMinutes(5) - _moment));
        Assert.True(session.IsUseRecordingDue(_now + TimeSpan.FromMinutes(5)));
    }
}
