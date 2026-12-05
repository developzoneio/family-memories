using Xunit.Sdk;

namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// A PostgreSQL container owned by a single test class, used through <c>IClassFixture</c>.
/// </summary>
/// <remarks>
/// Tests that stop or restart the database use this fixture, so they never disturb tests running in parallel on
/// <see cref="SharedDatabaseFixture"/>.
/// </remarks>
public sealed class DedicatedDatabaseFixture(IMessageSink messageSink) : PostgreSqlFixture(messageSink)
{
}
