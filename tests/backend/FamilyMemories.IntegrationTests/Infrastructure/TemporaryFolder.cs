namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// An empty folder for one test, deleted afterwards.
/// </summary>
public sealed class TemporaryFolder : IDisposable
{
    public string FolderPath { get; } = Directory.CreateTempSubdirectory("family-memories-").FullName;

    public void Write(string relativePath, string content)
    {
        var path = Path.Combine(FolderPath, relativePath);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, content);
    }

    public void Dispose()
    {
        Directory.Delete(FolderPath, recursive: true);
    }
}
