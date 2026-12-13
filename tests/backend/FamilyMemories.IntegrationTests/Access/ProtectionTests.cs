using System.Net;
using FamilyMemories.IntegrationTests.Infrastructure;

namespace FamilyMemories.IntegrationTests.Access;

/// <summary>
/// Guessing, other sites, search engines and logs (SPEC-004 AT-408, AT-410, AT-411; security review F2, I2).
/// </summary>
public sealed class ProtectionTests(MigratedDatabase database) : IClassFixture<MigratedDatabase>
{
    private readonly People _people = new(database, TimeProvider.System);

    [Fact]
    public async Task Change_WithoutTheHeader_IsRefused()
    {
        var (_, code) = await _people.AddAsync();
        using var factory = new ApiFactory(database.ConnectionString);
        using var device = new Device(factory);
        using var entered = await device.EnterAsync(code);

        using var refused = await device.SendAsync(HttpMethod.Post, Device.SIGN_OUT_PATH, hasChangeHeader: false);
        using var me = await device.SendAsync(HttpMethod.Get, Device.ME_PATH, hasChangeHeader: false);

        Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
        Assert.Equal(HttpStatusCode.OK, me.StatusCode);
    }

    [Fact]
    public async Task Enter_EleventhAttempt_IsRefusedForThatAddressOnly_AndWorksAgainLater()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (_, code) = await _people.AddAsync();
        using var factory = new ApiFactory(database.ConnectionString) { AttemptWindow = TimeSpan.FromSeconds(6) };
        using var guesser = new Device(factory);
        using var other = new Device(factory);

        // Starts the application first, so that the attempts are quick enough to fall within the time
        Assert.Equal(HttpStatusCode.OK, await TryAsync(other, code));
        for (var attempt = 0; attempt < 10; attempt++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, await TryAsync(guesser, "wrong"));
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, await TryAsync(guesser, code));
        Assert.Equal(HttpStatusCode.OK, await TryAsync(other, code));

        var status = HttpStatusCode.TooManyRequests;
        for (var second = 0; second < 30 && status == HttpStatusCode.TooManyRequests; second++)
        {
            await Task.Delay(TimeSpan.FromSeconds(1), cancellationToken);
            status = await TryAsync(guesser, code);
        }

        Assert.Equal(HttpStatusCode.OK, status);
    }

    [Theory]
    [InlineData("/", HttpStatusCode.OK)]
    [InlineData("/app.js", HttpStatusCode.OK)]
    [InlineData("/missing.js", HttpStatusCode.NotFound)]
    [InlineData("/api/health/live", HttpStatusCode.OK)]
    [InlineData("/api/unknown", HttpStatusCode.NotFound)]
    [InlineData("/api/access/me", HttpStatusCode.Unauthorized)]
    public async Task EveryAnswer_HasTheProtectiveHeaders(string path, HttpStatusCode status)
    {
        using var webRoot = new TemporaryFolder();
        webRoot.Write("index.html", "<html>the app</html>");
        webRoot.Write("app.js", "console.log('app')");
        using var factory = new ApiFactory(database.ConnectionString) { WebRoot = webRoot.FolderPath };
        using var device = new Device(factory);

        using var response = await device.SendAsync(HttpMethod.Get, path);

        Assert.Equal(status, response.StatusCode);
        AssertProtected(response);
        if (path.StartsWith("/api", StringComparison.Ordinal) == true)
        {
            Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
        }
    }

    [Fact]
    public async Task RefusedEntry_HasTheProtectiveHeaders()
    {
        using var factory = new ApiFactory(database.ConnectionString);
        using var device = new Device(factory);

        using var response = await device.EnterAsync("wrong");

        AssertProtected(response);
        Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
    }

    [Fact]
    public async Task Log_OfAFullRun_HoldsNoCodeAndNoSessionValue()
    {
        var (id, code) = await _people.AddAsync();
        using var factory = new ApiFactory(database.ConnectionString);
        using var device = new Device(factory);

        using var entered = await device.EnterAsync(code);
        var token = device.Token!;
        using var me = await device.SendAsync(HttpMethod.Get, Device.ME_PATH);
        using var signOut = await device.SendAsync(HttpMethod.Post, Device.SIGN_OUT_PATH);
        await _people.RevokeAsync(id);
        using var refused = await device.EnterAsync(code);

        Assert.Equal(HttpStatusCode.Unauthorized, refused.StatusCode);
        Assert.NotEmpty(factory.Logs.Entries);
        foreach (var entry in factory.Logs.Entries)
        {
            foreach (var secret in new[] { code, token, device.Address })
            {
                Assert.DoesNotContain(secret, $"{entry.Message} {entry.Exception}", StringComparison.Ordinal);
            }
        }
    }

    private void AssertProtected(HttpResponseMessage response)
    {
        Assert.Equal("no-referrer", Assert.Single(response.Headers.GetValues("Referrer-Policy")));
        Assert.Equal("noindex", Assert.Single(response.Headers.GetValues("X-Robots-Tag")));
        Assert.Equal("max-age=31536000", Assert.Single(response.Headers.GetValues("Strict-Transport-Security")));
        Assert.Equal("nosniff", Assert.Single(response.Headers.GetValues("X-Content-Type-Options")));
        Assert.StartsWith(
            "default-src 'self';",
            Assert.Single(response.Headers.GetValues("Content-Security-Policy")),
            StringComparison.Ordinal);
    }

    private async Task<HttpStatusCode> TryAsync(Device device, string code)
    {
        using var response = await device.EnterAsync(code);
        return response.StatusCode;
    }
}
