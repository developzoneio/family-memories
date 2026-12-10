using System.Net;
using FamilyMemories.IntegrationTests.Infrastructure;
using Npgsql;

namespace FamilyMemories.IntegrationTests.Health;

/// <summary>
/// Health responses and logs reveal no credentials or infrastructure detail (SPEC-001 AT-004, FR-005; LOG-01,
/// LOG-02).
/// </summary>
public sealed class NoSensitiveOutputTests(SharedDatabaseFixture database)
{
    private const string LIVE_PATH = "/api/health/live";
    private const string READY_PATH = "/api/health/ready";

    // Distinctive values for an unreachable database, so any leak of them is easy to detect
    private const string DOWN_HOST = "127.0.0.1";
    private const string DOWN_DATABASE = "fm_probe_database_name";
    private const string DOWN_USERNAME = "fm_probe_user_name";
    private const string DOWN_PASSWORD = "fm-probe-password-8Rk";

    private static readonly string[] _forbiddenMarkers = ["Exception", "   at ", "Npgsql", "Host=", "Password="];

    [Theory]
    [InlineData(LIVE_PATH)]
    [InlineData(READY_PATH)]
    public async Task Get_WithDatabaseAvailable_BodyHasNoSensitiveValues(string path)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var settings = new NpgsqlConnectionStringBuilder(database.ConnectionString);
        using var factory = new ApiFactory(database.ConnectionString);
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(path, cancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync(cancellationToken);
        AssertContainsNone(
            body,
            [settings.Host!, settings.Port.ToString(), settings.Database!, settings.Username!, settings.Password!]);
    }

    [Theory]
    [InlineData(LIVE_PATH, HttpStatusCode.OK)]
    [InlineData(READY_PATH, HttpStatusCode.ServiceUnavailable)]
    public async Task Get_WithDatabaseDown_BodyHasNoSensitiveValues(string path, HttpStatusCode expectedStatus)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var port = GetClosedPort();
        using var factory = new ApiFactory(CreateDownConnectionString(port));
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(path, cancellationToken);

        Assert.Equal(expectedStatus, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync(cancellationToken);
        AssertContainsNone(body, [DOWN_HOST, port.ToString(), DOWN_DATABASE, DOWN_USERNAME, DOWN_PASSWORD]);
    }

    [Fact]
    public async Task Ready_WithDatabaseDown_LogsCarryTraceIdAndNoSecrets()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var connectionString = CreateDownConnectionString(GetClosedPort());
        using var factory = new ApiFactory(connectionString);
        using var client = factory.CreateClient();
        factory.Logs.Clear();

        using var response = await client.GetAsync(READY_PATH, cancellationToken);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        var entries = factory.Logs.Entries;
        Assert.NotEmpty(entries);
        Assert.All(entries, entry =>
        {
            var text = entry.Message + Environment.NewLine + entry.Exception;
            Assert.DoesNotContain(connectionString, text, StringComparison.Ordinal);
            Assert.DoesNotContain(DOWN_PASSWORD, text, StringComparison.Ordinal);
            Assert.False(string.IsNullOrEmpty(entry.TraceId), $"Log entry without trace ID: {entry.Category}");
        });
    }

    private static void AssertContainsNone(string body, string[] values)
    {
        foreach (var value in values.Concat(_forbiddenMarkers))
        {
            Assert.DoesNotContain(value, body, StringComparison.Ordinal);
        }
    }

    private static string CreateDownConnectionString(int port)
    {
        return $"Host={DOWN_HOST};Port={port};Database={DOWN_DATABASE};Username={DOWN_USERNAME};"
            + $"Password={DOWN_PASSWORD}";
    }

    private static int GetClosedPort()
    {
        // The port was free a moment ago and nothing listens on it once the listener stops
        var listener = new System.Net.Sockets.TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }
}
