using FamilyMemories.Application.Photos;
using FamilyMemories.Domain.Photos;
using FamilyMemories.Infrastructure.Photos;
using FamilyMemories.IntegrationTests.Infrastructure;
using ImageMagick;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace FamilyMemories.IntegrationTests.Photos;

public sealed class RenditionStorageTests : IDisposable
{
    private readonly TemporaryFolder _folder = new();
    private readonly PhotoPaths _paths = new();

    public void Dispose()
    {
        _folder.Dispose();
    }

    [Fact]
    public async Task SaveRenditions_WritesAllFilesAndCanReplaceThemOnRetry()
    {
        var token = TestContext.Current.CancellationToken;
        var incoming = Directory.CreateDirectory(FullPath(PhotoPaths.INCOMING_FOLDER));
        var original = TestPhotos.Instance.CreateJpeg();
        var photo = Photo.Store(Guid.NewGuid(), Guid.NewGuid(), PhotoFormat.Jpeg, original.Length, [],
            new DateTimeOffset(2030, 2, 1, 1, 0, 0, TimeSpan.FromHours(7)));
        var storage = new PhotoStorage(
            Options.Create(new PhotoStorageOptions { Folder = _folder.FolderPath }),
            _paths, NullLogger<PhotoStorage>.Instance);
        using (var content = new MemoryStream(original))
        using (var upload = await storage.ReceiveAsync(photo.Id, content, token))
        {
            storage.KeepOriginal(upload, photo.OriginalFormat, photo.CreatedAt);
        }

        var originalPath = FullPath(_paths.GetOriginal(photo.Id, photo.CreatedAt, photo.OriginalFormat));
        var renderer = new MagickPhotoRenderer();
        var result = renderer.Render(originalPath, photo.OriginalFormat);
        await storage.SaveRenditionsAsync(photo, result, token);
        await AssertFilesAsync(result);
        Assert.Empty(incoming.GetFiles());

        // Block staging and verify the current files survive. Restoring the folder lets the retry replace all.
        incoming.Delete();
        var alternatePath = FullPath("other.jpg");
        using var alternate = new MagickImage(MagickColors.Blue, 800, 600);
        alternate.Write(alternatePath);
        var replacement = renderer.Render(alternatePath, PhotoFormat.Jpeg);
        await Assert.ThrowsAsync<DirectoryNotFoundException>(
            () => storage.SaveRenditionsAsync(photo, replacement, token));
        await AssertFilesAsync(result);

        incoming.Create();
        await storage.SaveRenditionsAsync(photo, replacement, token);
        await AssertFilesAsync(replacement);
        Assert.True(storage.HasRenditions(photo));
        foreach (var file in Directory.GetFiles(FullPath(Path.Combine(PhotoPaths.RENDITIONS_FOLDER, "2030", "01"))))
        {
            File.Move(file, $"{file}.away");
            Assert.False(storage.HasRenditions(photo), file);
            File.Move($"{file}.away", file);
        }

        Assert.Empty(incoming.GetFiles());
        Assert.Equal(original, await File.ReadAllBytesAsync(originalPath, token));

        async Task AssertFilesAsync(RenderedPhoto expected)
        {
            var folder = FullPath(Path.Combine(PhotoPaths.RENDITIONS_FOLDER, "2030", "01"));
            Assert.Equal(
                expected.Large.Content.ToArray(),
                await File.ReadAllBytesAsync(Path.Combine(folder, $"{photo.Id}-l.webp"), token));
            Assert.Equal(
                expected.Medium.Content.ToArray(),
                await File.ReadAllBytesAsync(Path.Combine(folder, $"{photo.Id}-m.webp"), token));
            Assert.Equal(
                expected.Small.Content.ToArray(),
                await File.ReadAllBytesAsync(Path.Combine(folder, $"{photo.Id}-s.webp"), token));
            Assert.Equal(3, Directory.GetFiles(folder).Length);
        }
    }

    private string FullPath(string relativePath)
    {
        return Path.Combine(_folder.FolderPath, relativePath);
    }
}
