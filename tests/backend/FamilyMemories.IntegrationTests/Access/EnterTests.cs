using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using FamilyMemories.Api.Access;
using FamilyMemories.Application.Access;
using FamilyMemories.Domain.Access;
using FamilyMemories.Infrastructure.Persistence;
using FamilyMemories.IntegrationTests.Infrastructure;

namespace FamilyMemories.IntegrationTests.Access;

/// <summary>
/// Entering with a personal link, and signing out (SPEC-004 AT-404, AT-408, AT-411).
/// </summary>
public sealed class EnterTests : IClassFixture<MigratedDatabase>, IDisposable
{
    private readonly MigratedDatabase _database;
    private readonly ApiFactory _factory;
    private readonly People _people;

    public EnterTests(MigratedDatabase database)
    {
        _database = database;
        _factory = new ApiFactory(database.ConnectionString);
        _people = new People(database, TimeProvider.System);
    }

    public void Dispose()
    {
        _factory.Dispose();
    }

    [Fact]
    public async Task Enter_OneLinkOnTwoDevices_BothAreIn_AndSigningOutEndsOneOnly()
    {
        var (id, code) = await _people.AddAsync();
        using var first = new Device(_factory);
        using var second = new Device(_factory);

        await AssertTesterAsync(await first.EnterAsync(code));
        await AssertTesterAsync(await second.EnterAsync(code));
        await AssertTesterAsync(await first.SendAsync(HttpMethod.Get, Device.ME_PATH));
        Assert.Equal(PersonState.Active, (await _people.GetAsync(id)).State);

        var token = first.Token;
        using var signOut = await first.SendAsync(HttpMethod.Post, Device.SIGN_OUT_PATH);
        Assert.Equal(HttpStatusCode.NoContent, signOut.StatusCode);
        Assert.Equal(string.Empty, first.Token);

        // Even a copy of the cookie no longer works
        first.Token = token;
        using var refused = await first.SendAsync(HttpMethod.Get, Device.ME_PATH);
        Assert.Equal(HttpStatusCode.Unauthorized, refused.StatusCode);
        await AssertTesterAsync(await second.SendAsync(HttpMethod.Get, Device.ME_PATH));
    }

    [Fact]
    public async Task Enter_TwiceOnOneDevice_KeepsOneSession()
    {
        var (id, code) = await _people.AddAsync();
        using var device = new Device(_factory);

        await AssertTesterAsync(await device.EnterAsync(code));
        await AssertTesterAsync(await device.EnterAsync(code));

        await using var context = _database.CreateContext();
        Assert.Single(context.Sessions.Where(session => session.MemberId == id).ToList());
    }

    [Fact]
    public async Task Enter_UnknownReplacedOrRevoked_GetsIdenticalAnswers()
    {
        var (replacedId, replacedCode) = await _people.AddAsync();
        var (revokedId, revokedCode) = await _people.AddAsync();
        await _people.ReplaceLinkAsync(replacedId);
        await _people.RevokeAsync(revokedId);
        using var device = new Device(_factory);

        var answers = new List<string>();
        foreach (var code in new[] { "unknown", replacedCode, revokedCode, string.Empty, null })
        {
            using var response = await device.EnterAsync(code);
            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
            Assert.Null(device.FindSetCookie(response));
            var body = JsonNode.Parse(
                await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken))!.AsObject();
            body.Remove("traceId");
            answers.Add(body.ToJsonString());
        }

        Assert.Single(answers.Distinct());
    }

    [Fact]
    public async Task Enter_SetsAProtectedCookie()
    {
        var (_, code) = await _people.AddAsync();
        using var device = new Device(_factory);

        using var response = await device.EnterAsync(code);

        var cookie = device.FindSetCookie(response)!;
        Assert.StartsWith("__Host-", cookie, StringComparison.Ordinal);
        var properties = cookie.Split("; ")[1..].Order(StringComparer.Ordinal);
        Assert.Equal(["httponly", "max-age=7776000", "path=/", "samesite=strict", "secure"], properties);
    }

    [Fact]
    public async Task Start_WhenTheLinkWasReplacedMeanwhile_IsRefused()
    {
        var (id, _) = await _people.AddAsync();
        await using var context = _database.CreateContext();
        var entering = (await context.Members.FindAsync([id], TestContext.Current.CancellationToken))!;
        await _people.ReplaceLinkAsync(id);

        var sessions = new SessionService(new AccessStore(context), new SecretGenerator(), TimeProvider.System);
        await Assert.ThrowsAsync<AccessChangedException>(() =>
            sessions.StartAsync(entering, null, TestContext.Current.CancellationToken));
    }

    private async Task AssertTesterAsync(HttpResponseMessage response)
    {
        using (response)
        {
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var me = await response.Content.ReadFromJsonAsync<MeResponse>(TestContext.Current.CancellationToken);
            Assert.Equal(new MeResponse("Tester", "Member"), me);
        }
    }
}
