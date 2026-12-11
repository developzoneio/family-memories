using System.Net;
using FamilyMemories.IntegrationTests.Infrastructure;

namespace FamilyMemories.IntegrationTests.Access;

/// <summary>
/// How long a device stays signed in, and what ends it (SPEC-004 AT-404, AT-405, AT-406).
/// </summary>
public sealed class SessionLifetimeTests : IClassFixture<MigratedDatabase>, IDisposable
{
    private readonly MigratedDatabase _database;
    private readonly TestClock _clock = new();
    private readonly ApiFactory _factory;
    private readonly People _people;

    public SessionLifetimeTests(MigratedDatabase database)
    {
        _database = database;
        _factory = new ApiFactory(database.ConnectionString) { Clock = _clock };
        _people = new People(database, _clock);
    }

    public void Dispose()
    {
        _factory.Dispose();
    }

    [Fact]
    public async Task Device_StaysSignedInUntil90DaysAfterItsLastUse()
    {
        var (_, code) = await _people.AddAsync();
        using var device = await EnterAsync(code);

        _clock.Advance(TimeSpan.FromDays(89));
        await AssertMeAsync(device, HttpStatusCode.OK);
        _clock.Advance(TimeSpan.FromDays(89));
        await AssertMeAsync(device, HttpStatusCode.OK);
        _clock.Advance(TimeSpan.FromDays(90));
        await AssertMeAsync(device, HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Use_IsRecordedAtMostEveryFiveMinutes_AndExtendsTheCookie()
    {
        var (id, code) = await _people.AddAsync();
        using var device = await EnterAsync(code);
        var entered = _clock.GetUtcNow();

        _clock.Advance(TimeSpan.FromMinutes(4));
        using var early = await device.SendAsync(HttpMethod.Get, Device.ME_PATH);
        Assert.Null(device.FindSetCookie(early));
        Assert.Equal(entered, (await _people.GetAsync(id)).LastUsedAt);

        _clock.Advance(TimeSpan.FromMinutes(1));
        using var due = await device.SendAsync(HttpMethod.Get, Device.ME_PATH);
        Assert.Contains("max-age=7776000", device.FindSetCookie(due), StringComparison.Ordinal);
        Assert.Equal(_clock.GetUtcNow(), (await _people.GetAsync(id)).LastUsedAt);
    }

    [Fact]
    public async Task Revoke_IsEffectiveOnTheNextRequest_ForThatPersonOnly()
    {
        var (id, code) = await _people.AddAsync();
        var (_, otherCode) = await _people.AddAsync();
        using var device = await EnterAsync(code);
        using var other = await EnterAsync(otherCode);

        await _people.RevokeAsync(id);

        await AssertMeAsync(device, HttpStatusCode.Unauthorized);
        await AssertMeAsync(other, HttpStatusCode.OK);
    }

    [Fact]
    public async Task ReplaceLink_SignsOutEveryDeviceOfThePerson()
    {
        var (id, code) = await _people.AddAsync();
        using var first = await EnterAsync(code);
        using var second = await EnterAsync(code);
        _clock.Advance(TimeSpan.FromSeconds(1));

        var newCode = await _people.ReplaceLinkAsync(id);

        await AssertMeAsync(first, HttpStatusCode.Unauthorized);
        await AssertMeAsync(second, HttpStatusCode.Unauthorized);
        using var third = await EnterAsync(newCode);
        await AssertMeAsync(third, HttpStatusCode.OK);
    }

    [Fact]
    public async Task Enter_DeletesExpiredSessions()
    {
        var (id, code) = await _people.AddAsync();
        using var old = await EnterAsync(code);
        _clock.Advance(TimeSpan.FromDays(90));

        using var current = await EnterAsync(code);

        await using var context = _database.CreateContext();
        Assert.Single(context.Sessions.Where(session => session.MemberId == id).ToList());
    }

    private async Task<Device> EnterAsync(string code)
    {
        var device = new Device(_factory);
        using var response = await device.EnterAsync(code);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return device;
    }

    private async Task AssertMeAsync(Device device, HttpStatusCode expected)
    {
        using var response = await device.SendAsync(HttpMethod.Get, Device.ME_PATH);
        Assert.Equal(expected, response.StatusCode);
    }
}
