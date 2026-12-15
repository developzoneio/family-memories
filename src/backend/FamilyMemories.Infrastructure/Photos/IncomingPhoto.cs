using FamilyMemories.Application.Photos;
using Microsoft.Extensions.Logging;

namespace FamilyMemories.Infrastructure.Photos;

public sealed class IncomingPhoto(Guid id, string filePath, ILogger logger) : IIncomingPhoto
{
    public Guid Id { get; } = id;

    public string FilePath { get; } = filePath;

    public long Bytes { get; set; }

    public byte[] Sha256 { get; set; } = [];

    public ReadOnlyMemory<byte> Header { get; set; }

    public void Dispose()
    {
        try
        {
            // Does nothing when the file was moved to its place
            File.Delete(FilePath);
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            // It is deleted at a later start (plan §4), and the reason of the refusal matters more
            logger.LogWarning(exception, "An incoming photo could not be deleted. PhotoId={PhotoId}", Id);
        }
    }
}
