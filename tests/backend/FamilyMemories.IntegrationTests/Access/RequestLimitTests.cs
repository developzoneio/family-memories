using System.Net;
using System.Text;
using FamilyMemories.IntegrationTests.Infrastructure;

namespace FamilyMemories.IntegrationTests.Access;

/// <summary>
/// A request may hold 64 KiB, unless it is an upload (SPEC-007 plan §5). On the real web server, because the one for
/// tests has no limit.
/// </summary>
public sealed class RequestLimitTests(MigratedDatabase database) : IClassFixture<MigratedDatabase>
{
    private const int LIMIT = 65_536;
    private const string END = "\"}";

    [Theory]
    [InlineData(Device.ENTER_PATH, HttpStatusCode.Unauthorized)]
    [InlineData("/api/posts", HttpStatusCode.BadRequest)]
    public async Task Send_OverTheLimit_IsRefusedAndAtTheLimitIsRead(string path, HttpStatusCode statusWhenRead)
    {
        using var factory = new ApiFactory(database.ConnectionString);
        factory.UseKestrel(port: 0);
        var (_, code) = await new People(database, TimeProvider.System).AddAsync();
        using var device = new Device(factory);
        using var entered = await device.EnterAsync(code);
        Assert.Equal(HttpStatusCode.OK, entered.StatusCode);

        // Otherwise the server closes the connection while the body is being sent, and the answer may not arrive
        device.WaitsBeforeSending = true;
        using var atTheLimit = await device.SendAsync(HttpMethod.Post, path, CreateBody(LIMIT));
        using var overTheLimit = await device.SendAsync(HttpMethod.Post, path, CreateBody(LIMIT + 1));

        Assert.Equal(statusWhenRead, atTheLimit.StatusCode);
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, overTheLimit.StatusCode);
        Assert.Equal("application/problem+json", overTheLimit.Content.Headers.ContentType?.MediaType);
    }

    /// <returns>A request that both routes can read, and refuse.</returns>
    private static StringContent CreateBody(int bytes)
    {
        var start = $$"""{"requestId":"{{Guid.NewGuid()}}","code":" """.TrimEnd();
        var filling = new string('a', bytes - start.Length - END.Length);
        return new StringContent($"{start}{filling}{END}", Encoding.UTF8, "application/json");
    }
}
