using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// The photo folder is checked, and cleared of unfinished uploads, when the API starts (SPEC-005 plan §4).
/// </summary>
public sealed class PhotoFolderTests
{
    // Never connected to: starting the API does not need the database
    private const string CONNECTION_STRING = "Host=127.0.0.1;Port=1;Database=family_memories";

    private static readonly DateTimeOffset _now = new(2030, 1, 10, 12, 0, 0, TimeSpan.Zero);

    [Fact]
    public void Start_WithWritableFolder_StartsAndLeavesNoFileBehind()
    {
        using var photos = new TemporaryFolder();
        using var factory = new ApiFactory(CONNECTION_STRING) { PhotoFolder = photos.FolderPath };

        using var client = factory.CreateClient();

        Assert.True(Directory.Exists(Path.Combine(photos.FolderPath, "incoming")));
        Assert.Empty(Directory.EnumerateFiles(photos.FolderPath, "*", SearchOption.AllDirectories));
    }

    [Fact]
    public void Start_WithoutFolder_FailsNamingTheSetting()
    {
        using var factory = new ApiFactory(CONNECTION_STRING) { PhotoFolder = string.Empty };

        AssertStartFails(factory, "is missing");
    }

    [Fact]
    public void Start_WithRelativeFolder_FailsNamingTheSetting()
    {
        using var factory = new ApiFactory(CONNECTION_STRING) { PhotoFolder = "photos" };

        AssertStartFails(factory, "is not a full path: photos");
    }

    [Fact]
    public void Start_WithFolderThatDoesNotExist_FailsWithoutCreatingIt()
    {
        using var parent = new TemporaryFolder();
        var missing = Path.Combine(parent.FolderPath, "missing");
        using var factory = new ApiFactory(CONNECTION_STRING) { PhotoFolder = missing };

        AssertStartFails(factory, $"names a folder that does not exist: {missing}");
        Assert.False(Directory.Exists(missing));
    }

    [Fact]
    public void Start_WithReadOnlyFolder_FailsNamingTheSetting()
    {
        using var photos = new TemporaryFolder();
        photos.DenyWriting();
        using var factory = new ApiFactory(CONNECTION_STRING) { PhotoFolder = photos.FolderPath };

        AssertStartFails(factory, $"names a folder that cannot be written: {photos.FolderPath}");
    }

    [Fact]
    public void Start_WithLeftovers_DeletesOnlyUploadsOlderThanOneDay()
    {
        using var photos = new TemporaryFolder();
        var old = WriteFile(photos, $"incoming/{Guid.NewGuid()}", TimeSpan.FromDays(1) + TimeSpan.FromSeconds(1));
        var recent = WriteFile(photos, $"incoming/{Guid.NewGuid()}", TimeSpan.FromDays(1) - TimeSpan.FromSeconds(1));
        var foreign = WriteFile(photos, "incoming/not-an-upload.txt", TimeSpan.FromDays(100));
        var original = WriteFile(photos, $"originals/2029/12/{Guid.NewGuid()}.jpg", TimeSpan.FromDays(100));
        using var factory = CreateFactory(photos);

        using var client = factory.CreateClient();

        Assert.False(File.Exists(old));
        Assert.True(File.Exists(recent));
        Assert.True(File.Exists(foreign));
        Assert.True(File.Exists(original));
        Assert.Contains(factory.Logs.Entries, entry => entry.Message.Contains("Count=1", StringComparison.Ordinal));
    }

    [Fact]
    public void Start_WithLeftoverInUse_StartsWithAWarningAndDeletesTheOthers()
    {
        Assert.SkipUnless(OperatingSystem.IsWindows(), "Only Windows refuses to delete a file that is in use");
        using var photos = new TemporaryFolder();
        var lockedId = new Guid("00000000-0000-7000-8000-000000000001");
        var locked = WriteFile(photos, $"incoming/{lockedId}", TimeSpan.FromDays(2));
        var other = WriteFile(photos, "incoming/00000000-0000-7000-8000-000000000002", TimeSpan.FromDays(2));
        using var factory = CreateFactory(photos);

        using (new FileStream(locked, FileMode.Open, FileAccess.Read, FileShare.None))
        {
            using var client = factory.CreateClient();
        }

        Assert.True(File.Exists(locked));
        Assert.False(File.Exists(other));
        Assert.Contains(factory.Logs.Entries, entry => entry.Level == LogLevel.Warning
            && entry.Message.Contains(lockedId.ToString(), StringComparison.Ordinal));
    }

    private static ApiFactory CreateFactory(TemporaryFolder photos)
    {
        return new ApiFactory(CONNECTION_STRING) { PhotoFolder = photos.FolderPath, Clock = new TestClock(_now) };
    }

    private static string WriteFile(TemporaryFolder folder, string relativePath, TimeSpan age)
    {
        folder.Write(relativePath, "content");
        var path = Path.Combine(folder.FolderPath, relativePath);
        File.SetLastWriteTimeUtc(path, (_now - age).UtcDateTime);
        return path;
    }

    private static void AssertStartFails(ApiFactory factory, string problem)
    {
        var exception = Record.Exception(() => factory.CreateClient());

        // Read from the log, as in StartupValidationTests: the exception can be an ObjectDisposedException
        Assert.NotNull(exception);
        var diagnostics = string.Join(
            Environment.NewLine, factory.Logs.Entries.Select(entry => $"{entry.Message} {entry.Exception}"));
        Assert.Contains(nameof(OptionsValidationException), diagnostics, StringComparison.Ordinal);
        Assert.Contains($"'{ApiFactory.PHOTO_FOLDER_KEY}' {problem}", diagnostics, StringComparison.Ordinal);
    }
}
