using System.Net;
using System.Net.Sockets;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.Extensions.Options;

namespace FamilyMemories.IntegrationTests.Configuration;

/// <summary>
/// Startup validation checks presence and format only and never connects to the database (plan §6; CFG-02).
/// </summary>
public sealed class StartupValidationTests
{
    private const string FAKE_SECRET = "fake-secret-for-tests-7Q2";
    private const string SECRET_FILE = "ConnectionStrings__Database";

    [Theory]
    [InlineData(null)]
    [InlineData("Host=localhost;Password=" + FAKE_SECRET + ";NotAConnectionKeyword=1")]
    // App Service passes the reference text itself when it cannot read the secret from Key Vault (SPEC-002 plan §3)
    [InlineData("@Microsoft.KeyVault(VaultName=" + FAKE_SECRET + ";SecretName=database-connection-string)")]
    public void Start_WithMissingOrMalformedConnectionString_FailsNamingTheSettingWithoutTheValue(
        string? connectionString)
    {
        using var factory = new ApiFactory(connectionString);

        var exception = Record.Exception(() => factory.CreateClient());

        // The content of the exception is not asserted: the failing host can dispose its services before
        // WebApplicationFactory reads them, which then throws ObjectDisposedException. The log always has the cause.
        Assert.NotNull(exception);
        var diagnostics = string.Join(
            Environment.NewLine, factory.Logs.Entries.Select(entry => $"{entry.Message} {entry.Exception}"));
        Assert.Contains(nameof(OptionsValidationException), diagnostics, StringComparison.Ordinal);
        Assert.Contains(ApiFactory.CONNECTION_STRING_KEY, diagnostics, StringComparison.Ordinal);
        Assert.DoesNotContain(FAKE_SECRET, diagnostics, StringComparison.Ordinal);
        Assert.DoesNotContain(FAKE_SECRET, exception.ToString(), StringComparison.Ordinal);
    }

    [Fact]
    public void Start_WithWellFormedConnectionStringToClosedPort_Starts()
    {
        var connectionString =
            $"Host=127.0.0.1;Port={GetClosedPort()};Database=family_memories;Username=test;Password=test";
        using var factory = new ApiFactory(connectionString);

        using var client = factory.CreateClient();

        Assert.NotNull(client);
    }

    [Fact]
    public void Start_WithConnectionStringInSecretFile_Starts()
    {
        using var secrets = new TemporaryFolder();
        secrets.Write(SECRET_FILE, "Host=127.0.0.1;Port=1;Database=family_memories;Username=test;Password=test\n");
        using var factory = new ApiFactory(null) { SecretsDirectory = secrets.FolderPath };

        using var client = factory.CreateClient();

        Assert.NotNull(client);
    }

    [Fact]
    public void Start_WithMalformedSecretFile_FailsWithoutTheValue()
    {
        using var secrets = new TemporaryFolder();
        secrets.Write(SECRET_FILE, "Password=" + FAKE_SECRET + ";NotAConnectionKeyword=1");
        using var factory = new ApiFactory("Host=localhost;Database=valid")
        {
            SecretsDirectory = secrets.FolderPath,
        };

        var exception = Record.Exception(() => factory.CreateClient());

        Assert.NotNull(exception);
        var diagnostics = string.Join(
            Environment.NewLine, factory.Logs.Entries.Select(entry => $"{entry.Message} {entry.Exception}"));
        Assert.Contains(ApiFactory.CONNECTION_STRING_KEY, diagnostics, StringComparison.Ordinal);
        Assert.DoesNotContain(FAKE_SECRET, diagnostics, StringComparison.Ordinal);
        Assert.DoesNotContain(FAKE_SECRET, exception.ToString(), StringComparison.Ordinal);
    }

    [Fact]
    public void Start_WithMissingSecretsDirectory_UsesTheOtherSettings()
    {
        using var secrets = new TemporaryFolder();
        using var factory = new ApiFactory("Host=127.0.0.1;Port=1;Database=family_memories")
        {
            SecretsDirectory = Path.Combine(secrets.FolderPath, "missing"),
        };

        using var client = factory.CreateClient();

        Assert.NotNull(client);
    }

    private static int GetClosedPort()
    {
        // The port was free a moment ago and nothing listens on it once the listener stops
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }
}
