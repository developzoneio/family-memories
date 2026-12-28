using FamilyMemories.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// A database of its own, with the application's tables, inside the shared container. Used through
/// <c>IClassFixture</c>.
/// </summary>
public sealed class MigratedDatabase(SharedDatabaseFixture shared) : IAsyncLifetime
{
    public string Name { get; } = $"test_{Guid.NewGuid():N}";

    public string ConnectionString => CreateConnectionString().ConnectionString;

    public async ValueTask InitializeAsync()
    {
        // Migrating creates the database
        await using var context = CreateContext();
        await context.Database.MigrateAsync();
    }

    public ValueTask DisposeAsync()
    {
        // The container is disposed with everything in it. Until then, idle connections of finished test classes would add
        // up to more than PostgreSQL accepts.
        using var connection = new NpgsqlConnection(ConnectionString);
        NpgsqlConnection.ClearPool(connection);
        return ValueTask.CompletedTask;
    }

    public FamilyMemoriesDbContext CreateContext()
    {
        return CreateContext(ConnectionString);
    }

    public FamilyMemoriesDbContext CreateContext(string connectionString)
    {
        return new FamilyMemoriesDbContext(
            new DbContextOptionsBuilder<FamilyMemoriesDbContext>().UseNpgsql(connectionString).Options);
    }

    public NpgsqlConnectionStringBuilder CreateConnectionString()
    {
        return new NpgsqlConnectionStringBuilder(shared.ConnectionString) { Database = Name };
    }

    /// <returns>How many connections to this database wait for a lock.</returns>
    public async Task<int> CountWaitingForALockAsync()
    {
        await using var context = CreateContext();
        return await context.Database
            .SqlQuery<int>($"""
                SELECT count(*)::int AS "Value" FROM pg_stat_activity
                WHERE datname = current_database() AND wait_event_type = 'Lock'
                """)
            .SingleAsync(TestContext.Current.CancellationToken);
    }
}
