using FamilyMemories.Infrastructure.Persistence;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace FamilyMemories.IntegrationTests.Database;

/// <summary>
/// The baseline migration is applied explicitly, is repeatable, and its history survives a database restart
/// (SPEC-001 AT-005; Backend Design DAT-05, DAT-06).
/// </summary>
/// <remarks>
/// Uses a dedicated container because one test stops and starts it.
/// </remarks>
public sealed class MigrationTests(DedicatedDatabaseFixture database) : IClassFixture<DedicatedDatabaseFixture>
{
    private const string BASELINE_MIGRATION_SUFFIX = "_Baseline";

    [Fact]
    public async Task Migrate_RunTwice_SecondRunSucceedsAndChangesNothing()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        await MigrateAsync(cancellationToken);
        var migrationsAfterFirstRun = await GetAppliedMigrationsAsync(cancellationToken);
        var tablesAfterFirstRun = await GetPublicTablesAsync(cancellationToken);

        await MigrateAsync(cancellationToken);

        Assert.Contains(migrationsAfterFirstRun, IsBaseline);
        Assert.Equal(migrationsAfterFirstRun, await GetAppliedMigrationsAsync(cancellationToken));
        Assert.Equal(tablesAfterFirstRun, await GetPublicTablesAsync(cancellationToken));
    }

    [Fact]
    public async Task Migrate_RecordsTheBaselineMigrationInTheHistory()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        await MigrateAsync(cancellationToken);

        var migrations = await GetAppliedMigrationsAsync(cancellationToken);
        Assert.Single(migrations, IsBaseline);
    }

    [Fact]
    public async Task Restart_StopAndStartTheSameContainer_MigrationHistoryRemains()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        await MigrateAsync(cancellationToken);
        var migrationsBeforeRestart = await GetAppliedMigrationsAsync(cancellationToken);

        await database.Container.StopAsync(cancellationToken);
        await database.Container.StartAsync(cancellationToken);

        // The restart closed every pooled connection, and the host port is unchanged, so the pool must be dropped
        NpgsqlConnection.ClearAllPools();

        Assert.Contains(migrationsBeforeRestart, IsBaseline);
        Assert.Equal(migrationsBeforeRestart, await GetAppliedMigrationsAsync(cancellationToken));
    }

    private static bool IsBaseline(string migrationId)
    {
        return migrationId.EndsWith(BASELINE_MIGRATION_SUFFIX, StringComparison.Ordinal);
    }

    private FamilyMemoriesDbContext CreateContext()
    {
        // The connection string is read on every call, so the test never depends on the port staying the same
        var options = new DbContextOptionsBuilder<FamilyMemoriesDbContext>()
            .UseNpgsql(database.ConnectionString)
            .Options;
        return new FamilyMemoriesDbContext(options);
    }

    private async Task MigrateAsync(CancellationToken cancellationToken)
    {
        await using var context = CreateContext();
        await context.Database.MigrateAsync(cancellationToken);
    }

    private async Task<List<string>> GetAppliedMigrationsAsync(CancellationToken cancellationToken)
    {
        await using var context = CreateContext();
        var migrations = await context.Database.GetAppliedMigrationsAsync(cancellationToken);
        return migrations.ToList();
    }

    private async Task<List<string>> GetPublicTablesAsync(CancellationToken cancellationToken)
    {
        await using var context = CreateContext();
        return await context.Database
            .SqlQueryRaw<string>(
                "SELECT table_name AS \"Value\" FROM information_schema.tables "
                + "WHERE table_schema = 'public' ORDER BY table_name")
            .ToListAsync(cancellationToken);
    }
}
