using System.Runtime.Versioning;
using System.Security.AccessControl;
using System.Security.Principal;

namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// An empty folder for one test, deleted afterwards.
/// </summary>
public sealed class TemporaryFolder : IDisposable
{
    private Action? _allowWriting;

    public string FolderPath { get; } = Directory.CreateTempSubdirectory("family-memories-").FullName;

    public void Write(string relativePath, string content)
    {
        var path = Path.Combine(FolderPath, relativePath);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, content);
    }

    /// <summary>
    /// Takes away the right to create anything in this folder, until the test ends.
    /// </summary>
    public void DenyWriting()
    {
        // Without "== true", which the platform analyzer does not understand
        if (OperatingSystem.IsWindows())
        {
            _allowWriting = DenyWritingOnWindows();
        }
        else
        {
            _allowWriting = DenyWritingOnUnix();
        }
    }

    public void Dispose()
    {
        _allowWriting?.Invoke();
        _allowWriting = null;

        // A host under test can be disposed twice, and its folder with it
        if (Directory.Exists(FolderPath) == true)
        {
            Directory.Delete(FolderPath, recursive: true);
        }
    }

    /// <returns>What gives the right back.</returns>
    [SupportedOSPlatform("windows")]
    private Action DenyWritingOnWindows()
    {
        // The read-only attribute of a Windows folder does not protect its content, so a real permission is needed
        var folder = new DirectoryInfo(FolderPath);
        var rule = new FileSystemAccessRule(
            WindowsIdentity.GetCurrent().User!,
            FileSystemRights.CreateFiles | FileSystemRights.CreateDirectories,
            InheritanceFlags.ContainerInherit,
            PropagationFlags.None,
            AccessControlType.Deny);
        var security = folder.GetAccessControl();
        security.AddAccessRule(rule);
        folder.SetAccessControl(security);
        return () =>
        {
            security.RemoveAccessRule(rule);
            folder.SetAccessControl(security);
        };
    }

    /// <returns>What gives the right back.</returns>
    [UnsupportedOSPlatform("windows")]
    private Action DenyWritingOnUnix()
    {
        var mode = File.GetUnixFileMode(FolderPath);
        File.SetUnixFileMode(FolderPath, UnixFileMode.UserRead | UnixFileMode.UserExecute);
        return () => File.SetUnixFileMode(FolderPath, mode);
    }
}
