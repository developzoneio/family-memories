using Testcontainers.PostgreSql;
using Testcontainers.Xunit;
using Xunit.Sdk;

namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// A disposable PostgreSQL container on the pinned image, started before the first test that uses it.
/// </summary>
public abstract class PostgreSqlFixture(IMessageSink messageSink)
    : ContainerFixture<PostgreSqlBuilder, PostgreSqlContainer>(messageSink)
{
    /// <summary>
    /// The connection string for the container's current host port, which can change after a restart.
    /// </summary>
    public string ConnectionString => Container.GetConnectionString();

    protected override PostgreSqlBuilder Configure()
    {
        return new PostgreSqlBuilder(DatabaseImage.TAG);
    }
}
