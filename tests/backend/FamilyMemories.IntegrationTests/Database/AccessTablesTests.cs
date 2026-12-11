using FamilyMemories.Domain.Access;
using FamilyMemories.Infrastructure.Persistence;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace FamilyMemories.IntegrationTests.Database;

/// <summary>
/// The database itself keeps the rules of access (SPEC-004 FR-401, NFR-402; plan §3).
/// </summary>
public sealed class AccessTablesTests(SharedDatabaseFixture shared)
{
    private static readonly DateTimeOffset _now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task Save_SecondAdmin_IsRefused()
    {
        var database = await CreateDatabaseAsync();
        await using var context = database.CreateContext();
        context.Members.Add(Member.CreateAdmin("first", "hash", _now));
        await context.SaveChangesAsync(TestContext.Current.CancellationToken);

        context.Members.Add(Member.CreateAdmin("second", "hash", _now));

        await AssertRefusedAsync(context, "ux_members_one_admin");
    }

    [Fact]
    public async Task Save_TwoPeopleWithTheSameLink_IsRefused()
    {
        var database = await CreateDatabaseAsync();
        await using var context = database.CreateContext();

        context.Members.Add(Member.CreatePerson("First", [1], _now));
        context.Members.Add(Member.CreatePerson("Second", [1], _now));

        await AssertRefusedAsync(context, "ux_members_link_hash");
    }

    [Fact]
    public async Task ApplicationRole_UsesTheTablesButCannotChangeThem()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var database = new MigratedDatabase(shared);
        var role = $"app_{Guid.NewGuid():N}";
        await CreateRoleAsync(database, role);
        await database.InitializeAsync();

        var connection = database.CreateConnectionString();
        connection.Username = role;
        connection.Password = role;
        await using var context = database.CreateContext(connection.ConnectionString);

        var member = Member.CreatePerson("Tester", [1], _now);
        context.Members.Add(member);
        context.Sessions.Add(Session.Start(member, [1], _now));
        await context.SaveChangesAsync(cancellationToken);
        member.Revoke(_now);
        await context.SaveChangesAsync(cancellationToken);
        await context.Sessions.ExecuteDeleteAsync(cancellationToken);

        var error = await Assert.ThrowsAsync<PostgresException>(() =>
            context.Database.ExecuteSqlRawAsync("ALTER TABLE members ADD COLUMN extra text", cancellationToken));
        Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, error.SqlState);
    }

    private async Task<MigratedDatabase> CreateDatabaseAsync()
    {
        var database = new MigratedDatabase(shared);
        await database.InitializeAsync();
        return database;
    }

    private async Task AssertRefusedAsync(FamilyMemoriesDbContext context, string constraint)
    {
        var error = await Assert.ThrowsAsync<DbUpdateException>(() =>
            context.SaveChangesAsync(TestContext.Current.CancellationToken));
        var cause = Assert.IsType<PostgresException>(error.InnerException);
        Assert.Equal(constraint, cause.ConstraintName);
    }

    /// <summary>
    /// Creates an empty database whose tables, when created, the role may use as in production. Keep the rights equal
    /// to infra/home-server/db-init/10-application-role.sh.
    /// </summary>
    private async Task CreateRoleAsync(MigratedDatabase database, string role)
    {
        await ExecuteAsync(shared.ConnectionString, $"CREATE DATABASE {database.Name}");
        await ExecuteAsync(
            database.ConnectionString,
            $"""
            CREATE ROLE {role} LOGIN PASSWORD '{role}';
            REVOKE CONNECT ON DATABASE {database.Name} FROM PUBLIC;
            GRANT CONNECT ON DATABASE {database.Name} TO {role};
            GRANT USAGE ON SCHEMA public TO {role};
            ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {role};
            ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO {role};
            """);
    }

    private async Task ExecuteAsync(string connectionString, string sql)
    {
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync(TestContext.Current.CancellationToken);
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync(TestContext.Current.CancellationToken);
    }
}
