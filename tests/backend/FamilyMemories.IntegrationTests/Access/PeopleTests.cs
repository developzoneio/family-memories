using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using FamilyMemories.Domain.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Access;

/// <summary>
/// The Admin manages who may enter (SPEC-004 AT-402, AT-405, AT-406, AT-409).
/// </summary>
public sealed class PeopleTests : IClassFixture<MigratedDatabase>, IAsyncLifetime
{
    private const string PEOPLE_PATH = "/api/admin/people";
    private const string NAME = "Invented Person";
    private const string OTHER_NAME = "Another Invented Person";
    private const string TOO_LONG_NAME = "1234567890123456789012345678901234567890123456789012345678901";

    private readonly MigratedDatabase _database;

    // It stands still unless a test moves it, so ending the sessions must not depend on the time
    private readonly TestClock _clock = new();
    private readonly ApiFactory _factory;
    private Device _admin = null!;

    public PeopleTests(MigratedDatabase database)
    {
        _database = database;
        _factory = new ApiFactory(database.ConnectionString) { Clock = _clock };
    }

    public async ValueTask InitializeAsync()
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        _admin = await account.SignInAsync();
    }

    public async ValueTask DisposeAsync()
    {
        _admin.Dispose();
        await _factory.DisposeAsync();
    }

    [Fact]
    public async Task Add_GivesALinkThatWorks_AndTheListFollowsItsUse()
    {
        var (id, code) = await AddAsync($"  {NAME} ");

        // 128 bits (NFR-401)
        Assert.Equal(22, code.Length);
        var added = await GetAsync(id);
        Assert.Equal(["id", "lastUsedAt", "name", "state"], added.Select(item => item.Key).Order());
        Assert.Equal(NAME, (string?)added["name"]);
        Assert.Equal(nameof(PersonState.NeverEntered), (string?)added["state"]);
        Assert.Null(added["lastUsedAt"]);

        _clock.Advance(TimeSpan.FromHours(1));
        using var device = await EnterAsync(code);

        var entered = await GetAsync(id);
        Assert.Equal(nameof(PersonState.Active), (string?)entered["state"]);
        Assert.Equal(_clock.GetUtcNow(), (DateTimeOffset)entered["lastUsedAt"]!);
    }

    [Theory]
    [InlineData("")]
    [InlineData("  ")]
    [InlineData(TOO_LONG_NAME)]
    [InlineData(null)]
    public async Task AddOrRename_WithAnInvalidName_ChangesNothing(string? name)
    {
        var (id, _) = await AddAsync(NAME);
        var before = (await ListAsync()).ToJsonString();

        using var add = await SendAsync(HttpMethod.Post, PEOPLE_PATH, new { name });
        using var rename = await SendAsync(HttpMethod.Patch, $"{PEOPLE_PATH}/{id}", new { name });

        Assert.Equal(HttpStatusCode.BadRequest, add.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, rename.StatusCode);
        Assert.Equal(before, (await ListAsync()).ToJsonString());
    }

    [Fact]
    public async Task Rename_ChangesThatNameOnly_AndKeepsTheDeviceSignedIn()
    {
        var (id, code) = await AddAsync(NAME);
        var (otherId, _) = await AddAsync(NAME);
        using var device = await EnterAsync(code);

        using var response = await SendAsync(HttpMethod.Patch, $"{PEOPLE_PATH}/{id}", new { name = OTHER_NAME });

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(OTHER_NAME, (string?)(await GetAsync(id))["name"]);
        Assert.Equal(NAME, (string?)(await GetAsync(otherId))["name"]);
        using var me = await device.SendAsync(HttpMethod.Get, Device.ME_PATH);
        Assert.Contains(OTHER_NAME, await ReadAsync(me), StringComparison.Ordinal);
    }

    [Fact]
    public async Task ReplaceLink_StopsTheOldLinkAndEveryDeviceOfThatPersonOnly()
    {
        var (id, code) = await AddAsync(NAME);
        var (_, otherCode) = await AddAsync(OTHER_NAME);
        using var first = await EnterAsync(code);
        using var second = await EnterAsync(code);
        using var other = await EnterAsync(otherCode);

        var newCode = await ReplaceLinkAsync(id);

        await AssertMeAsync(first, HttpStatusCode.Unauthorized);
        await AssertMeAsync(second, HttpStatusCode.Unauthorized);
        await AssertMeAsync(other, HttpStatusCode.OK);
        await AssertMeAsync(_admin, HttpStatusCode.OK);
        await AssertLinkRefusedAsync(code);
        Assert.Equal(0, await CountSessionsAsync(id));
        Assert.Equal(nameof(PersonState.NeverEntered), (string?)(await GetAsync(id))["state"]);
        using var third = await EnterAsync(newCode);
        await AssertMeAsync(third, HttpStatusCode.OK);
    }

    [Fact]
    public async Task Revoke_StopsThatPersonOnly_AndGivingAccessBackKeepsTheSamePerson()
    {
        var (id, code) = await AddAsync(NAME);
        var (_, otherCode) = await AddAsync(OTHER_NAME);
        using var device = await EnterAsync(code);
        using var other = await EnterAsync(otherCode);

        using var response = await SendAsync(HttpMethod.Post, $"{PEOPLE_PATH}/{id}/revoke");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        await AssertMeAsync(device, HttpStatusCode.Unauthorized);
        await AssertMeAsync(other, HttpStatusCode.OK);
        await AssertMeAsync(_admin, HttpStatusCode.OK);
        await AssertLinkRefusedAsync(code);
        Assert.Equal(0, await CountSessionsAsync(id));
        Assert.Equal(nameof(PersonState.Revoked), (string?)(await GetAsync(id))["state"]);

        var newCode = await ReplaceLinkAsync(id);

        using var returned = await EnterAsync(newCode);
        await AssertMeAsync(returned, HttpStatusCode.OK);
        await AssertMeAsync(device, HttpStatusCode.Unauthorized);
        await AssertLinkRefusedAsync(code);
        Assert.Equal(nameof(PersonState.Active), (string?)(await GetAsync(id))["state"]);
    }

    [Fact]
    public async Task EveryAdminRoute_RefusesAMember()
    {
        var (id, code) = await AddAsync(NAME);
        using var member = await EnterAsync(code);
        var before = (await ListAsync()).ToJsonString();
        var routes = _factory.FindRoutes()
            .Where(route => route.Address.StartsWith("/api/admin", StringComparison.Ordinal)
                && route.Address != Device.ADMIN_SIGN_IN_PATH)
            .ToList();

        Assert.Equal(5, routes.Count);
        foreach (var (method, address) in routes)
        {
            using var response = await member.SendAsync(
                method,
                address.Replace("{id}", id.ToString(), StringComparison.Ordinal),
                JsonContent.Create(new { name = OTHER_NAME }));

            Assert.True(response.StatusCode == HttpStatusCode.Forbidden, $"{method} {address}: {response.StatusCode}");
            Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        }

        Assert.Equal(before, (await ListAsync()).ToJsonString());
    }

    [Fact]
    public async Task TheAdminAndUnknownPeople_CannotBeChanged()
    {
        await using var context = _database.CreateContext();
        var admin = await context.Members.AsNoTracking().SingleAsync(
            member => member.Role == MemberRole.Admin, TestContext.Current.CancellationToken);
        Assert.DoesNotContain(await ListAsync(), person => (Guid)person!["id"]! == admin.Id);

        foreach (var id in new[] { admin.Id, Guid.NewGuid() })
        {
            using var rename = await SendAsync(HttpMethod.Patch, $"{PEOPLE_PATH}/{id}", new { name = OTHER_NAME });
            using var replace = await SendAsync(HttpMethod.Post, $"{PEOPLE_PATH}/{id}/link");
            using var revoke = await SendAsync(HttpMethod.Post, $"{PEOPLE_PATH}/{id}/revoke");

            Assert.Equal(HttpStatusCode.NotFound, rename.StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, replace.StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, revoke.StatusCode);
        }

        await AssertMeAsync(_admin, HttpStatusCode.OK);
        var after = await context.Members.AsNoTracking().SingleAsync(
            member => member.Role == MemberRole.Admin, TestContext.Current.CancellationToken);
        Assert.Equivalent(admin, after, strict: true);
    }

    [Fact]
    public async Task ACode_AppearsOnlyInTheAnswerThatCreatesIt()
    {
        var (id, firstCode) = await AddAsync(NAME);
        var secondCode = await ReplaceLinkAsync(id);
        using var device = await EnterAsync(secondCode);

        using var list = await SendAsync(HttpMethod.Get, PEOPLE_PATH);
        using var rename = await SendAsync(HttpMethod.Patch, $"{PEOPLE_PATH}/{id}", new { name = OTHER_NAME });
        using var revoke = await SendAsync(HttpMethod.Post, $"{PEOPLE_PATH}/{id}/revoke");

        var texts = _factory.Logs.Entries.Select(entry => $"{entry.Message} {entry.Exception}").ToList();
        Assert.NotEmpty(texts);
        foreach (var text in texts)
        {
            Assert.DoesNotContain(NAME, text, StringComparison.Ordinal);
            Assert.DoesNotContain(OTHER_NAME, text, StringComparison.Ordinal);
        }

        texts.AddRange([await ReadAsync(list), await ReadAsync(rename), await ReadAsync(revoke)]);
        foreach (var text in texts)
        {
            Assert.DoesNotContain(firstCode, text, StringComparison.Ordinal);
            Assert.DoesNotContain(secondCode, text, StringComparison.Ordinal);
        }
    }

    /// <summary>
    /// For example in two browser tabs. An answer of 401 would wrongly say that the Admin is signed out.
    /// </summary>
    [Theory]
    [InlineData("PATCH", "")]
    [InlineData("POST", "/link")]
    [InlineData("POST", "/revoke")]
    public async Task Change_WhenThePersonChangesAtTheSameMoment_IsAConflict(string method, string action)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (id, _) = await AddAsync(NAME);
        await using var context = _database.CreateContext();
        await using var transaction = await context.Database.BeginTransactionAsync(cancellationToken);
        var changedAt = _clock.GetUtcNow().AddSeconds(1);
        await context.Members.Where(member => member.Id == id).ExecuteUpdateAsync(
            row => row.SetProperty(member => member.AccessChangedAt, changedAt), cancellationToken);

        var change = SendAsync(
            HttpMethod.Parse(method), $"{PEOPLE_PATH}/{id}{action}", new { name = OTHER_NAME });
        await WaitUntilBlockedAsync();
        await transaction.CommitAsync(cancellationToken);

        using var response = await change;
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        await AssertMeAsync(_admin, HttpStatusCode.OK);
        var person = await GetAsync(id);
        Assert.Equal(NAME, (string?)person["name"]);
        Assert.Equal(nameof(PersonState.NeverEntered), (string?)person["state"]);
    }

    private async Task WaitUntilBlockedAsync()
    {
        await using var context = _database.CreateContext();
        for (var attempt = 0; attempt < 100; attempt++)
        {
            var count = await context.Database.SqlQuery<int>(
                $"""
                SELECT count(*)::int AS "Value" FROM pg_stat_activity
                WHERE datname = current_database() AND wait_event_type = 'Lock'
                """).SingleAsync(TestContext.Current.CancellationToken);
            if (count > 0)
            {
                return;
            }

            await Task.Delay(TimeSpan.FromMilliseconds(100), TestContext.Current.CancellationToken);
        }

        Assert.Fail("The request did not reach the database.");
    }

    private async Task<(Guid Id, string Code)> AddAsync(string name)
    {
        using var response = await SendAsync(HttpMethod.Post, PEOPLE_PATH, new { name });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = JsonNode.Parse(await ReadAsync(response))!;
        return ((Guid)body["id"]!, (string)body["code"]!);
    }

    private async Task<string> ReplaceLinkAsync(Guid id)
    {
        using var response = await SendAsync(HttpMethod.Post, $"{PEOPLE_PATH}/{id}/link");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = JsonNode.Parse(await ReadAsync(response))!;
        Assert.Equal(id, (Guid)body["id"]!);
        return (string)body["code"]!;
    }

    private async Task<JsonArray> ListAsync()
    {
        using var response = await SendAsync(HttpMethod.Get, PEOPLE_PATH);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return JsonNode.Parse(await ReadAsync(response))!.AsArray();
    }

    private async Task<JsonObject> GetAsync(Guid id)
    {
        var people = await ListAsync();
        return Assert.Single(people, person => (Guid)person!["id"]! == id)!.AsObject();
    }

    private Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, object? body = null)
    {
        return _admin.SendAsync(method, path, body is null ? null : JsonContent.Create(body));
    }

    private async Task<Device> EnterAsync(string code)
    {
        var device = new Device(_factory);
        using var response = await device.EnterAsync(code);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return device;
    }

    private async Task AssertLinkRefusedAsync(string code)
    {
        using var device = new Device(_factory);
        using var response = await device.EnterAsync(code);
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    private async Task AssertMeAsync(Device device, HttpStatusCode expected)
    {
        using var response = await device.SendAsync(HttpMethod.Get, Device.ME_PATH);
        Assert.Equal(expected, response.StatusCode);
    }

    private async Task<int> CountSessionsAsync(Guid id)
    {
        await using var context = _database.CreateContext();
        return await context.Sessions.CountAsync(
            session => session.MemberId == id, TestContext.Current.CancellationToken);
    }

    private Task<string> ReadAsync(HttpResponseMessage response)
    {
        return response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
    }
}
