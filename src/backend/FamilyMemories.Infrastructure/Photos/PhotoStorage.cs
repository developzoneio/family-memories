using System.Buffers;
using System.Security.Cryptography;
using FamilyMemories.Application.Photos;
using FamilyMemories.Domain.Photos;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace FamilyMemories.Infrastructure.Photos;

public sealed class PhotoStorage(
    IOptions<PhotoStorageOptions> options,
    PhotoPaths paths,
    ILogger<PhotoStorage> logger) : IPhotoStorage
{
    private const int BUFFER_LENGTH = 81_920;

    private readonly Lock _renditionMoves = new();

    public async Task<IIncomingPhoto> ReceiveAsync(Guid id, Stream content, CancellationToken cancellationToken)
    {
        var photo = new IncomingPhoto(id, GetFullPath(paths.GetIncoming(id)), logger);
        try
        {
            await WriteAsync(photo, content, cancellationToken);
            return photo;
        }
        catch
        {
            // Whatever went wrong, the part that arrived is of no use
            photo.Dispose();
            throw;
        }
    }

    public void KeepOriginal(IIncomingPhoto photo, PhotoFormat format, DateTimeOffset createdAt)
    {
        var path = GetFullPath(paths.GetOriginal(photo.Id, createdAt, format));
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.Move(photo.FilePath, path);
    }

    public string GetOriginalPath(Photo photo)
    {
        return GetFullPath(paths.GetOriginal(photo.Id, photo.CreatedAt, photo.OriginalFormat));
    }

    public bool HasRenditions(Photo photo)
    {
        return Enum.GetValues<RenditionSize>().All(size => File.Exists(GetRenditionPath(photo, size)));
    }

    public async Task SaveRenditionsAsync(Photo photo, RenderedPhoto rendered, CancellationToken cancellationToken)
    {
        using var large = new IncomingPhoto(photo.Id, GetFullPath(paths.GetIncoming(Guid.NewGuid())), logger);
        using var medium = new IncomingPhoto(photo.Id, GetFullPath(paths.GetIncoming(Guid.NewGuid())), logger);
        using var small = new IncomingPhoto(photo.Id, GetFullPath(paths.GetIncoming(Guid.NewGuid())), logger);
        await File.WriteAllBytesAsync(large.FilePath, rendered.Large.Content, cancellationToken);
        await File.WriteAllBytesAsync(medium.FilePath, rendered.Medium.Content, cancellationToken);
        await File.WriteAllBytesAsync(small.FilePath, rendered.Small.Content, cancellationToken);

        var largePath = GetRenditionPath(photo, RenditionSize.Large);
        Directory.CreateDirectory(Path.GetDirectoryName(largePath)!);
        lock (_renditionMoves)
        {
            cancellationToken.ThrowIfCancellationRequested();
            File.Move(large.FilePath, largePath, overwrite: true);
            File.Move(medium.FilePath, GetRenditionPath(photo, RenditionSize.Medium), overwrite: true);
            File.Move(small.FilePath, GetRenditionPath(photo, RenditionSize.Small), overwrite: true);
        }
    }

    public Stream? OpenRendition(Photo photo, RenditionSize size)
    {
        try
        {
            // The photo can be deleted while it is being sent
            return new FileStream(
                GetRenditionPath(photo, size), FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete,
                BUFFER_LENGTH, useAsync: true);
        }
        catch (Exception exception) when (exception is FileNotFoundException or DirectoryNotFoundException)
        {
            return null;
        }
    }

    public void Delete(Photo photo)
    {
        string[] files =
        [
            GetOriginalPath(photo),
            .. Enum.GetValues<RenditionSize>().Select(size => GetRenditionPath(photo, size)),
        ];
        foreach (var file in files)
        {
            try
            {
                File.Delete(file);
            }
            catch (DirectoryNotFoundException)
            {
                // There are no renditions of that month yet, so nothing is left to delete
            }
            catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
            {
                // The photo is gone for everyone, but the maintainer has to delete this file by hand
                logger.LogError(exception, "A file of a deleted photo is still there. PhotoId={PhotoId}", photo.Id);
            }
        }
    }

    private async Task WriteAsync(IncomingPhoto photo, Stream content, CancellationToken cancellationToken)
    {
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        var header = new MemoryStream(PhotoFormatDetector.HEADER_LENGTH);
        var buffer = ArrayPool<byte>.Shared.Rent(BUFFER_LENGTH);
        try
        {
            await using var file = new FileStream(
                photo.FilePath, FileMode.CreateNew, FileAccess.Write, FileShare.Read, bufferSize: 0, useAsync: true);
            int length;
            while ((length = await ReadAsync(content, buffer, cancellationToken)) > 0)
            {
                photo.Bytes += length;
                if (photo.Bytes > PhotoLimits.MAX_BYTES)
                {
                    throw new PhotoTooLargeException();
                }

                hash.AppendData(buffer, 0, length);
                header.Write(buffer, 0, (int)Math.Min(length, header.Capacity - header.Length));
                await file.WriteAsync(buffer.AsMemory(0, length), cancellationToken);
            }

            // The person is told that the photo is safe, so it must survive a power cut
            file.Flush(flushToDisk: true);
        }
        finally
        {
            ArrayPool<byte>.Shared.Return(buffer);
        }

        photo.Sha256 = hash.GetHashAndReset();
        photo.Header = header.ToArray();
    }

    private async Task<int> ReadAsync(Stream content, byte[] buffer, CancellationToken cancellationToken)
    {
        try
        {
            return await content.ReadAsync(buffer, cancellationToken);
        }
        catch (IOException)
        {
            // Not logged: an upload that breaks off is nothing unusual
            throw new PhotoMissingException();
        }
    }

    private string GetRenditionPath(Photo photo, RenditionSize size)
    {
        return GetFullPath(size switch
        {
            RenditionSize.Small => paths.GetSmallRendition(photo.Id, photo.CreatedAt),
            RenditionSize.Medium => paths.GetMediumRendition(photo.Id, photo.CreatedAt),
            RenditionSize.Large => paths.GetLargeRendition(photo.Id, photo.CreatedAt),
            _ => throw new ArgumentOutOfRangeException(nameof(size), size, message: null),
        });
    }

    private string GetFullPath(string path)
    {
        return Path.GetFullPath(Path.Combine(options.Value.Folder!, path));
    }
}
