using System.Reflection;

namespace FamilyMemories.Api.Diagnostics;

/// <summary>
/// The commit this API was built from (SPEC-002 FR-203). It goes to the logs only, never into a response
/// (SPEC-001 FR-005).
/// </summary>
public sealed class BuildVersion
{
    private const string UNKNOWN_COMMIT = "unknown";
    private const char COMMIT_SEPARATOR = '+';

    public BuildVersion(Assembly assembly)
    {
        // The .NET SDK writes the informational version as "<version>+<commit SHA>" when it builds in a Git checkout
        var version = assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion;
        var separatorIndex = version?.IndexOf(COMMIT_SEPARATOR) ?? -1;
        Commit = version is null || separatorIndex < 0 ? UNKNOWN_COMMIT : version[(separatorIndex + 1)..];
    }

    public string Commit { get; }
}
