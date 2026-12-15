using FamilyMemories.Infrastructure.Persistence;
using Npgsql;

namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// A database with the application's tables, used with the rights that the application has in production. Keep the
/// rights equal to infra/home-server/db-init/10-application-role.sh.
/// </summary>
public sealed class ProductionRoleDatabase
{
    private readonly MigratedDatabase _database;
    private readonly string _connectionString;

    private ProductionRoleDatabase(MigratedDatabase database, string connectionString)
    {
        _database = database;
        _connectionString = connectionString;
    }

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

    public FamilyMemoriesDbContext CreateContext()
    {
        return _database.CreateContext(_connectionString);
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
