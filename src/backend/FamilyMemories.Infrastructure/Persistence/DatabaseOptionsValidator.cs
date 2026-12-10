using Microsoft.Extensions.Options;
using Npgsql;

namespace FamilyMemories.Infrastructure.Persistence;

/// <summary>
/// Checks that the database connection string is present and well formed, without connecting (plan §6; CFG-02).
/// </summary>
/// <remarks>
/// An unreachable database is a readiness failure, not a startup failure, so this validator never opens a
/// connection. Failure messages name the configuration key and never contain the value, which holds a password.
/// </remarks>
public sealed class DatabaseOptionsValidator : IValidateOptions<DatabaseOptions>
{
    private const string SETUP_HINT =
        "Set it with 'dotnet user-secrets' or the environment variable ConnectionStrings__Database "
        + "(see README, Local development > Setup).";

    public ValidateOptionsResult Validate(string? name, DatabaseOptions options)
    {
        if (string.IsNullOrWhiteSpace(options.ConnectionString) == true)
        {
            return ValidateOptionsResult.Fail(
                $"The configuration value '{DatabaseOptions.CONNECTION_STRING_KEY}' is missing. {SETUP_HINT}");
        }

        if (IsWellFormed(options.ConnectionString) == false)
        {
            return ValidateOptionsResult.Fail(
                $"The configuration value '{DatabaseOptions.CONNECTION_STRING_KEY}' is not a valid PostgreSQL "
                + "connection string with Host and Database. The value is not shown because it may contain a "
                + $"password. {SETUP_HINT}");
        }

        return ValidateOptionsResult.Success;
    }

    private bool IsWellFormed(string connectionString)
    {
        NpgsqlConnectionStringBuilder builder;
        try
        {
            builder = new NpgsqlConnectionStringBuilder(connectionString);
        }
        catch (ArgumentException)
        {
            // Not logged: the parser message can quote parts of the value, and the caller reports the key instead
            return false;
        }

        return string.IsNullOrWhiteSpace(builder.Host) == false
            && string.IsNullOrWhiteSpace(builder.Database) == false;
    }
}
