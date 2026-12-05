using FamilyMemories.IntegrationTests.Infrastructure;
using Xunit.Sdk;

[assembly: AssemblyFixture(typeof(SharedDatabaseFixture))]

namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// One PostgreSQL container shared by every test in the assembly.
/// </summary>
/// <remarks>
/// xUnit v3 runs test classes in parallel, so a test that uses this fixture must never stop or restart the
/// container. Such tests take <see cref="DedicatedDatabaseFixture"/> instead.
/// </remarks>
public sealed class SharedDatabaseFixture(IMessageSink messageSink) : PostgreSqlFixture(messageSink)
{
}
