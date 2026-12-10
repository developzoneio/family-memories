using System.Net;
using System.Net.Sockets;
using Testcontainers.PostgreSql;
using Xunit.Sdk;

namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// A PostgreSQL container owned by a single test class, used through <c>IClassFixture</c>.
/// </summary>
/// <remarks>
/// Tests that stop or restart the database use this fixture, so they never disturb tests running in parallel on
/// <see cref="SharedDatabaseFixture"/>. The host port is fixed for the container's lifetime, because Docker would
/// otherwise assign a new random port on restart and an API started before the restart could not reconnect.
/// </remarks>
public sealed class DedicatedDatabaseFixture(IMessageSink messageSink) : PostgreSqlFixture(messageSink)
{
    private const int POSTGRES_CONTAINER_PORT = 5432;

    protected override PostgreSqlBuilder Configure()
    {
        return base.Configure().WithPortBinding(GetFreeHostPort(), POSTGRES_CONTAINER_PORT);
    }

    private int GetFreeHostPort()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }
}
