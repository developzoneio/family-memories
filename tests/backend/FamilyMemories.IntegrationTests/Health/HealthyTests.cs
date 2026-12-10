using System.Net;
using FamilyMemories.IntegrationTests.Infrastructure;

namespace FamilyMemories.IntegrationTests.Health;

/// <summary>
/// With the database available, both health endpoints report healthy (SPEC-001 AT-002; plan §5).
/// </summary>
public sealed class HealthyTests(SharedDatabaseFixture database)
{
    private const string HEALTHY_BODY = """{"status":"deliberately-broken"}""";

    [Theory]
    [InlineData("/api/health/live")]
    [InlineData("/api/health/ready")]
    public async Task Get_WithDatabaseAvailable_Returns200AndHealthy(string path)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        using var factory = new ApiFactory(database.ConnectionString);
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(path, cancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(HEALTHY_BODY, await response.Content.ReadAsStringAsync(cancellationToken));
    }
}
