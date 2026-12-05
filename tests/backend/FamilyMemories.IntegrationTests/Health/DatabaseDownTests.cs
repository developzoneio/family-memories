using System.Net;
using FamilyMemories.IntegrationTests.Infrastructure;

namespace FamilyMemories.IntegrationTests.Health;

/// <summary>
/// When the database stops, readiness reports 503 while liveness stays 200, and readiness recovers after the
/// database starts again, without restarting the API (SPEC-001 AT-003, NFR-006; plan §5).
/// </summary>
/// <remarks>
/// Uses a dedicated container because the test stops and starts it.
/// </remarks>
public sealed class DatabaseDownTests(DedicatedDatabaseFixture database) : IClassFixture<DedicatedDatabaseFixture>
{
    private const string LIVE_PATH = "/api/health/live";
    private const string READY_PATH = "/api/health/ready";
    private const string HEALTHY_BODY = """{"status":"healthy"}""";
    private const string UNHEALTHY_BODY = """{"status":"unhealthy"}""";

    private static readonly TimeSpan _recoveryTimeout = TimeSpan.FromSeconds(30);
    private static readonly TimeSpan _recoveryPollInterval = TimeSpan.FromMilliseconds(500);

    [Fact]
    public async Task Ready_WhenDatabaseStopsAndStarts_Reports503ThenRecovers_WhileLiveStays200()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        using var factory = new ApiFactory(database.ConnectionString);
        using var client = factory.CreateClient();
        await AssertResponseAsync(client, READY_PATH, HttpStatusCode.OK, HEALTHY_BODY, cancellationToken);

        await database.Container.StopAsync(cancellationToken);

        await AssertResponseAsync(
            client, READY_PATH, HttpStatusCode.ServiceUnavailable, UNHEALTHY_BODY, cancellationToken);
        await AssertResponseAsync(client, LIVE_PATH, HttpStatusCode.OK, HEALTHY_BODY, cancellationToken);

        await database.Container.StartAsync(cancellationToken);

        await WaitUntilReadyAsync(client, cancellationToken);
        await AssertResponseAsync(client, READY_PATH, HttpStatusCode.OK, HEALTHY_BODY, cancellationToken);
    }

    private static async Task AssertResponseAsync(
        HttpClient client,
        string path,
        HttpStatusCode expectedStatus,
        string expectedBody,
        CancellationToken cancellationToken)
    {
        using var response = await client.GetAsync(path, cancellationToken);

        Assert.Equal(expectedStatus, response.StatusCode);
        Assert.Equal(expectedBody, await response.Content.ReadAsStringAsync(cancellationToken));
    }

    private static async Task WaitUntilReadyAsync(HttpClient client, CancellationToken cancellationToken)
    {
        // Pooled connections from before the restart may fail once, so readiness can take a moment to recover
        var deadline = DateTime.UtcNow + _recoveryTimeout;
        while (DateTime.UtcNow < deadline)
        {
            using var response = await client.GetAsync(READY_PATH, cancellationToken);
            if (response.StatusCode == HttpStatusCode.OK)
            {
                return;
            }

            await Task.Delay(_recoveryPollInterval, cancellationToken);
        }
    }
}
