using FamilyMemories.Infrastructure.Persistence;
using Npgsql;

namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// A database with the application's tables, used with the rights that the application has in production. Keep the
/// rights equal to infra/home-server/db-init/10-application-role.sh.
/// </summary>
public sealed class ProductionRoleDatabase : IAsyncDisposable
{
    private ProductionRoleDatabase(MigratedDatabase database, string connectionString)
    {
        Database = database;
        ConnectionString = connectionString;
    }

    /// <summary>
    /// The same database with the rights of its owner.
    /// </summary>
    public MigratedDatabase Database { get; }

    /// <summary>
    /// The connection string of the application's role.
    /// </summary>
    public string ConnectionString { get; }

    public static async Task<ProductionRoleDatabase> CreateAsync(
        SharedDatabaseFixture shared, CancellationToken cancellationToken)
    {
        var database = new MigratedDatabase(shared);
        var role = $"app_{Guid.NewGuid():N}";
        await ExecuteAsync(shared.ConnectionString, $"CREATE DATABASE {database.Name}", cancellationToken);

        // Before the tables exist, as in production
        await ExecuteAsync(
            database.ConnectionString,
            $"""
            CREATE ROLE {role} LOGIN PASSWORD '{role}';
            REVOKE CONNECT ON DATABASE {database.Name} FROM PUBLIC;
            GRANT CONNECT ON DATABASE {database.Name} TO {role};
            GRANT USAGE ON SCHEMA public TO {role};
            ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {role};
            ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO {role};
            """,
            cancellationToken);
        await database.InitializeAsync();

        var connection = database.CreateConnectionString();
        connection.Username = role;
        connection.Password = role;
        return new ProductionRoleDatabase(database, connection.ConnectionString);
    }

    /// <returns>Another database, opened by the same role.</returns>
    public ProductionRoleDatabase At(MigratedDatabase database)
    {
        var connection = new NpgsqlConnectionStringBuilder(ConnectionString) { Database = database.Name };
        return new ProductionRoleDatabase(database, connection.ConnectionString);
    }

    public FamilyMemoriesDbContext CreateContext()
    {
        return Database.CreateContext(ConnectionString);
    }

    /// <summary>
    /// Releases the idle connections, as <see cref="MigratedDatabase"/> does.
    /// </summary>
    public ValueTask DisposeAsync()
    {
        using var connection = new NpgsqlConnection(ConnectionString);
        NpgsqlConnection.ClearPool(connection);
        return Database.DisposeAsync();
    }

    private static async Task ExecuteAsync(
        string connectionString, string sql, CancellationToken cancellationToken)
    {
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync(cancellationToken);
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync(cancellationToken);
    }
}
