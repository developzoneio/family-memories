using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using FamilyMemories.Api.Access;
using FamilyMemories.IntegrationTests.Infrastructure;

namespace FamilyMemories.IntegrationTests.Access;

/// <summary>
/// The Admin signs in with a username and a password (SPEC-004 AT-408, AT-410, AT-414).
/// </summary>
public sealed class AdminSignInTests(MigratedDatabase database, SharedDatabaseFixture shared)
    : IClassFixture<MigratedDatabase>
{
    private const string WRONG_PASSWORD = "a wrong password";

    [Fact]
    public async Task SignIn_IsTheAdmin_UntilSigningOut()
    {
        using var factory = new ApiFactory(database.ConnectionString);
        await new AdminAccount(factory).SetAsync();
        using var device = new Device(factory);

        using var response = await device.SignInAsync(AdminAccount.USERNAME, AdminAccount.PASSWORD);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var me = await response.Content.ReadFromJsonAsync<MeResponse>(TestContext.Current.CancellationToken);
        Assert.Equal(new MeResponse(AdminAccount.USERNAME, "Admin"), me);
        var cookie = device.FindSetCookie(response)!;
        Assert.StartsWith("__Host-", cookie, StringComparison.Ordinal);
        var properties = cookie.Split("; ")[1..].Order(StringComparer.Ordinal);
        Assert.Equal(["httponly", "max-age=604800", "path=/", "samesite=strict", "secure"], properties);

        await AssertMeAsync(device, HttpStatusCode.OK);
        var token = device.Token;
        using var signOut = await device.SendAsync(HttpMethod.Post, Device.SIGN_OUT_PATH);
        device.Token = token;
        await AssertMeAsync(device, HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task SignIn_LastsUntil7DaysAfterTheLastUse()
    {
        var clock = new TestClock();
        using var factory = new ApiFactory(database.ConnectionString) { Clock = clock };
        var account = new AdminAccount(factory);
        await account.SetAsync();
        using var device = await account.SignInAsync();

        clock.Advance(TimeSpan.FromDays(6));
        await AssertMeAsync(device, HttpStatusCode.OK);
        clock.Advance(TimeSpan.FromDays(6));
        await AssertMeAsync(device, HttpStatusCode.OK);
        clock.Advance(TimeSpan.FromDays(7));
        await AssertMeAsync(device, HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task SignIn_WrongUsernameOrPassword_GetsIdenticalAnswersAndAlwaysChecksAPasswordHash()
    {
        var hasher = new FakePasswordHasher();
        using var factory = new ApiFactory(database.ConnectionString) { PasswordHasher = hasher };
        await new AdminAccount(factory).SetAsync();

        var answers = new List<string>();
        foreach (var (username, password) in new (string?, string?)[]
        {
            (AdminAccount.USERNAME, WRONG_PASSWORD),
            ("unknown", AdminAccount.PASSWORD),
            ("unknown", WRONG_PASSWORD),
            (AdminAccount.USERNAME, null),
            (null, AdminAccount.PASSWORD),
            (null, null),
        })
        {
            answers.Add(await AssertRefusedAfterCheckingAHashAsync(factory, hasher, username, password));
        }

        Assert.Single(answers.Distinct());
    }

    [Fact]
    public async Task SignIn_BeforeAnAdminExists_IsRefusedTheSameWay()
    {
        var empty = new MigratedDatabase(shared);
        await empty.InitializeAsync();
        var hasher = new FakePasswordHasher();
        using var factory = new ApiFactory(empty.ConnectionString) { PasswordHasher = hasher };

        await AssertRefusedAfterCheckingAHashAsync(factory, hasher, AdminAccount.USERNAME, AdminAccount.PASSWORD);
    }

    [Fact]
    public async Task SignIn_SixthAttempt_IsRefusedForThatAddressOnly_AndWorksAgainLater()
    {
        using var factory = CreateFastFactory();
        await new AdminAccount(factory).SetAsync();
        using var guesser = new Device(factory);
        using var other = new Device(factory);

        // Starts the application first, so that the attempts are quick enough to fall within the time
        Assert.Equal(HttpStatusCode.OK, await TryAsync(other, AdminAccount.PASSWORD));
        await AssertRefusedAsync(guesser, 5);

        Assert.Equal(HttpStatusCode.TooManyRequests, await TryAsync(guesser, AdminAccount.PASSWORD));
        Assert.Equal(HttpStatusCode.OK, await TryAsync(other, AdminAccount.PASSWORD));
        await AssertWorksAgainAsync(guesser);
    }

    [Fact]
    public async Task SignIn_FromAnotherAddressOfTheSameIpv6Network_SharesTheLimit()
    {
        using var factory = CreateFastFactory();
        await new AdminAccount(factory).SetAsync();
        using var guesser = new Device(factory) { Address = "2001:db8:1:2::1" };
        using var neighbour = new Device(factory) { Address = "2001:db8:1:2:ffff::9" };
        using var otherNetwork = new Device(factory) { Address = "2001:db8:1:3::1" };

        // Starts the application first, so that the attempts are quick enough to fall within the time
        Assert.Equal(HttpStatusCode.OK, await TryAsync(otherNetwork, AdminAccount.PASSWORD));
        await AssertRefusedAsync(guesser, 5);

        Assert.Equal(HttpStatusCode.TooManyRequests, await TryAsync(neighbour, AdminAccount.PASSWORD));
        Assert.Equal(HttpStatusCode.OK, await TryAsync(otherNetwork, AdminAccount.PASSWORD));
    }

    [Fact]
    public async Task SignIn_ThirtyFirstAttemptOfAll_IsRefusedForEveryAddress_AndWorksAgainLater()
    {
        using var factory = CreateFastFactory();
        await new AdminAccount(factory).SetAsync();

        // Starts the application first, so that the attempts are quick enough to fall within the time
        using var first = new Device(factory);
        using var started = await first.SendAsync(HttpMethod.Get, "/api/health/live");
        for (var address = 0; address < 6; address++)
        {
            using var guesser = new Device(factory);
            await AssertRefusedAsync(guesser, 5);
        }

        using var newcomer = new Device(factory);
        Assert.Equal(HttpStatusCode.TooManyRequests, await TryAsync(newcomer, AdminAccount.PASSWORD));
        await AssertWorksAgainAsync(newcomer);
    }

    [Fact]
    public async Task SignIn_ManyAttemptsFromOneAddress_DoNotKeepTheAdminOut()
    {
        using var factory = CreateFastFactory();
        await new AdminAccount(factory).SetAsync();
        using var guesser = new Device(factory);
        using var other = new Device(factory);

        await AssertRefusedAsync(guesser, 5);
        for (var attempt = 0; attempt < 40; attempt++)
        {
            Assert.Equal(HttpStatusCode.TooManyRequests, await TryAsync(guesser, WRONG_PASSWORD));
        }

        Assert.Equal(HttpStatusCode.OK, await TryAsync(other, AdminAccount.PASSWORD));
    }

    [Fact]
    public async Task Limits_OfTheAdmin_DoNotAffectPersonalLinks()
    {
        using var factory = CreateFastFactory();
        await new AdminAccount(factory).SetAsync();
        var (_, code) = await new People(database, TimeProvider.System).AddAsync();
        using var device = new Device(factory);

        await AssertRefusedAsync(device, 5);
        Assert.Equal(HttpStatusCode.TooManyRequests, await TryAsync(device, WRONG_PASSWORD));

        using var entered = await device.EnterAsync(code);
        Assert.Equal(HttpStatusCode.OK, entered.StatusCode);
    }

    [Fact]
    public async Task Log_OfSigningIn_HoldsNoUsernameAndNoPassword()
    {
        using var factory = new ApiFactory(database.ConnectionString);
        var account = new AdminAccount(factory);
        await account.SetAsync();
        using var device = await account.SignInAsync();
        using var wrong = await device.SignInAsync("unknown-person", WRONG_PASSWORD);

        Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);
        Assert.NotEmpty(factory.Logs.Entries);
        foreach (var entry in factory.Logs.Entries)
        {
            foreach (var secret in new[]
            {
                AdminAccount.USERNAME, AdminAccount.PASSWORD, "unknown-person", WRONG_PASSWORD, device.Token!,
            })
            {
                Assert.DoesNotContain(secret, $"{entry.Message} {entry.Exception}", StringComparison.Ordinal);
            }
        }
    }

    private ApiFactory CreateFastFactory()
    {
        return new ApiFactory(database.ConnectionString)
        {
            AttemptWindow = TimeSpan.FromSeconds(6),
            PasswordHasher = new FakePasswordHasher(),
        };
    }

    private async Task<string> AssertRefusedAfterCheckingAHashAsync(
        ApiFactory factory, FakePasswordHasher hasher, string? username, string? password)
    {
        using var device = new Device(factory);
        var useCount = hasher.UseCount;

        using var response = await device.SignInAsync(username, password);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Null(device.FindSetCookie(response));
        Assert.Equal(useCount + 1, hasher.UseCount);
        var body = JsonNode.Parse(
            await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken))!.AsObject();
        body.Remove("traceId");
        return body.ToJsonString();
    }

    private async Task AssertRefusedAsync(Device device, int attempts)
    {
        for (var attempt = 0; attempt < attempts; attempt++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, await TryAsync(device, WRONG_PASSWORD));
        }
    }

    private async Task AssertWorksAgainAsync(Device device)
    {
        var status = HttpStatusCode.TooManyRequests;
        for (var second = 0; second < 30 && status == HttpStatusCode.TooManyRequests; second++)
        {
            await Task.Delay(TimeSpan.FromSeconds(1), TestContext.Current.CancellationToken);
            status = await TryAsync(device, AdminAccount.PASSWORD);
        }

        Assert.Equal(HttpStatusCode.OK, status);
    }

    private async Task<HttpStatusCode> TryAsync(Device device, string password)
    {
        using var response = await device.SignInAsync(AdminAccount.USERNAME, password);
        return response.StatusCode;
    }

    private async Task AssertMeAsync(Device device, HttpStatusCode expected)
    {
        using var response = await device.SendAsync(HttpMethod.Get, Device.ME_PATH);
        Assert.Equal(expected, response.StatusCode);
    }
}
