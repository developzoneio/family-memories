using System.Net;
using System.Net.Sockets;
using FamilyMemories.IntegrationTests.Infrastructure;

namespace FamilyMemories.IntegrationTests.Configuration;

/// <summary>
/// Startup validation checks presence and format only and never connects to the database (plan §6; CFG-02).
/// </summary>
public sealed class StartupValidationTests
{
    private const string FAKE_SECRET = "fake-secret-for-tests-7Q2";

    [Theory]
    [InlineData(null)]
    [InlineData("Host=localhost;Password=" + FAKE_SECRET + ";NotAConnectionKeyword=1")]
    public void Start_WithMissingOrMalformedConnectionString_FailsNamingTheSettingWithoutTheValue(
        string? connectionString)
    {
        using var factory = new ApiFactory(connectionString);

        var exception = Record.Exception(() => factory.CreateClient());

        Assert.NotNull(exception);
        var messages = CollectMessages(exception);
        Assert.Contains(ApiFactory.CONNECTION_STRING_KEY, messages, StringComparison.Ordinal);
        Assert.DoesNotContain(FAKE_SECRET, messages, StringComparison.Ordinal);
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

    private static string CollectMessages(Exception exception)
    {
        var messages = new List<string>();
        for (var current = exception; current is not null; current = current.InnerException)
        {
            messages.Add(current.Message);
        }

        return string.Join(Environment.NewLine, messages);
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
