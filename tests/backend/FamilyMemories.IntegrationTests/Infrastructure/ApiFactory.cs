using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Logging;

namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// Hosts the API in memory with the database connection string passed through configuration (Backend Design CFG-01).
/// </summary>
public sealed class ApiFactory : WebApplicationFactory<Program>
{
    public const string CONNECTION_STRING_KEY = "ConnectionStrings:Database";

    private const string SECRETS_DIRECTORY_KEY = "SecretsDirectory";
    private const string TEST_ENVIRONMENT = "Testing";

    private readonly string? _connectionString;

    /// <param name="connectionString">The connection string to use, or <c>null</c> to leave it unset.</param>
    public ApiFactory(string? connectionString)
    {
        _connectionString = connectionString;
    }

    /// <summary>
    /// The folder of the built frontend, or <c>null</c> for an API without one, as in development.
    /// </summary>
    public string? WebRoot { get; init; }

    /// <summary>
    /// The folder of secret files, or <c>null</c> to leave it unset.
    /// </summary>
    public string? SecretsDirectory { get; init; }

    /// <summary>
    /// Every log entry the API wrote, in addition to its normal logging.
    /// </summary>
    public LogCaptureProvider Logs { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        // A dedicated environment keeps developer user secrets and appsettings.Development.json out of the tests
        builder.UseEnvironment(TEST_ENVIRONMENT);

        // An explicit empty value also hides a connection string set in the developer's shell environment
        builder.UseSetting(CONNECTION_STRING_KEY, _connectionString ?? string.Empty);

        if (WebRoot is not null)
        {
            builder.UseWebRoot(WebRoot);
        }

        if (SecretsDirectory is not null)
        {
            builder.UseSetting(SECRETS_DIRECTORY_KEY, SecretsDirectory);
        }

        builder.ConfigureLogging(logging => logging.AddProvider(Logs));
    }
}
