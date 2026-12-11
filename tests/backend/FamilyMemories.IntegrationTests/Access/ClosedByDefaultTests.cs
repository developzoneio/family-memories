using System.Net;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;

namespace FamilyMemories.IntegrationTests.Access;

/// <summary>
/// Every route refuses a request without a session, except the known public ones (SPEC-004 AT-407).
/// </summary>
public sealed class ClosedByDefaultTests : IDisposable
{
    private const string ANY_METHOD = "ANY";

    private const string CONNECTION_STRING =
        "Host=127.0.0.1;Port=1;Database=family_memories;Username=test;Password=test";

    // Adding a route here makes it public: that needs a decision in a specification
    private static readonly string[] _publicRoutes =
    [
        "/api/health/live",
        "/api/health/ready",
        "/api/access/enter",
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
        var routes = FindRoutes(factory);

        // Guards against a mistake in this test that would leave nothing to check
        var addresses = routes.Select(route => route.Address).ToList();
        Assert.Contains(Device.ME_PATH, addresses);
        Assert.Empty(_publicRoutes.Except(addresses));
        foreach (var (method, address) in routes.Where(route => _publicRoutes.Contains(route.Address) == false))
        {
            var path = address.Replace("{id}", Guid.Empty.ToString(), StringComparison.Ordinal);

            using var response = await device.SendAsync(
                method == ANY_METHOD ? HttpMethod.Get : HttpMethod.Parse(method), path);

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

    private List<(string Method, string Address)> FindRoutes(ApiFactory factory)
    {
        return factory.Services.GetServices<EndpointDataSource>()
            .SelectMany(source => source.Endpoints)
            .OfType<RouteEndpoint>()
            .SelectMany(endpoint =>
                (endpoint.Metadata.GetMetadata<IHttpMethodMetadata>()?.HttpMethods is { Count: > 0 } methods
                    ? methods
                    : [ANY_METHOD])
                .Select(method => (method, endpoint.RoutePattern.RawText!)))
            .Distinct()
            .ToList();
    }
}
