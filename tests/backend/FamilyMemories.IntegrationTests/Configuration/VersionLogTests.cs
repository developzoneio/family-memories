using FamilyMemories.IntegrationTests.Infrastructure;

namespace FamilyMemories.IntegrationTests.Configuration;

/// <summary>
/// The API logs which commit it was built from, so a deployed version can be identified (SPEC-002 FR-203).
/// </summary>
public sealed class VersionLogTests
{
    private const string CONNECTION_STRING =
        "Host=127.0.0.1;Port=1;Database=family_memories;Username=test;Password=test";

    [Fact]
    public void Start_LogsTheCommitOfTheBuildOnce()
    {
        using var factory = new ApiFactory(CONNECTION_STRING);
        using var client = factory.CreateClient();

        var messages = factory.Logs.Entries
            .Select(entry => entry.Message)
            .Where(message => message.Contains("Commit=", StringComparison.Ordinal));

        Assert.Matches("Commit=[0-9a-f]{40}$", Assert.Single(messages));
    }
}
