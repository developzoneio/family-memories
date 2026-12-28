using System.Net;
using System.Net.Http.Json;
using FamilyMemories.IntegrationTests.Infrastructure;

namespace FamilyMemories.IntegrationTests.Access;

/// <summary>
/// Every route refuses a request without a session, except the known public ones (SPEC-004 AT-407).
/// </summary>
public sealed class ClosedByDefaultTests : IDisposable
{
    private const string CONNECTION_STRING =
        "Host=127.0.0.1;Port=1;Database=family_memories;Username=test;Password=test";

    // Adding a route here makes it public: that needs a decision in a specification
    private static readonly string[] _publicRoutes =
    [
        "/api/health/live",
        "/api/health/ready",
        "/api/access/enter",
        "/api/admin/sign-in",
        "/api/{**path}",
        "{*path:nonfile}",
    ];

    private readonly TemporaryFolder _webRoot = new();

    public ClosedByDefaultTests()
    {
        _webRoot.Write("index.html", "<html>the app</html>");
    }

    public void Dispose()
    {
        _webRoot.Dispose();
    }

    [Fact]
    public async Task Send_WithoutSession_IsRefusedByEveryRouteThatIsNotPublic()
    {
        using var factory = new ApiFactory(CONNECTION_STRING) { WebRoot = _webRoot.FolderPath };
        using var device = new Device(factory);
        var routes = factory.FindRoutes();

        // Guards against a mistake in this test that would leave nothing to check
        var addresses = routes.Select(route => route.Address).ToList();
        Assert.Contains(Device.ME_PATH, addresses);
        Assert.Contains("/api/photos/{id}/large", addresses);
        Assert.Contains((HttpMethod.Get, "/api/posts/"), routes);
        Assert.Contains((HttpMethod.Get, "/api/posts/{id}"), routes);
        Assert.Contains((HttpMethod.Patch, "/api/posts/{id}"), routes);
        Assert.Contains((HttpMethod.Delete, "/api/posts/{id}"), routes);
        Assert.Contains((HttpMethod.Get, "/api/posts/{id}/comments"), routes);
        Assert.Contains((HttpMethod.Post, "/api/posts/{id}/comments"), routes);
        Assert.Contains((HttpMethod.Delete, "/api/comments/{id}"), routes);
        Assert.Contains((HttpMethod.Get, "/api/posts/{id}/reactions"), routes);
        Assert.Contains((HttpMethod.Put, "/api/posts/{id}/reaction"), routes);
        Assert.Contains((HttpMethod.Delete, "/api/posts/{id}/reaction"), routes);
        Assert.Contains((HttpMethod.Get, "/api/timeline/"), routes);
        Assert.Contains((HttpMethod.Get, "/api/timeline/months"), routes);
        Assert.Empty(_publicRoutes.Except(addresses));
        foreach (var (method, address) in routes.Where(route => _publicRoutes.Contains(route.Address) == false))
        {
            var path = address.Replace("{id}", Guid.Empty.ToString(), StringComparison.Ordinal);

            // A body, because without one a route that expects it is not found
            using var response = await device.SendAsync(method, path, JsonContent.Create(new { }));

            Assert.True(
                response.StatusCode == HttpStatusCode.Unauthorized, $"{method} {address}: {response.StatusCode}");
            Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        }
    }

    [Theory]
    [InlineData("/")]
    [InlineData("/api/health/live")]
    public async Task Get_PublicRouteWithACookieAndNoDatabase_Answers(string path)
    {
        using var factory = new ApiFactory(CONNECTION_STRING) { WebRoot = _webRoot.FolderPath };
        using var device = new Device(factory) { Token = "any" };

        using var response = await device.SendAsync(HttpMethod.Get, path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
