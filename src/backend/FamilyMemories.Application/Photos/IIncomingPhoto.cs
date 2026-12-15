namespace FamilyMemories.Application.Photos;

/// <summary>
/// A file that has arrived and is not stored yet. Disposing of it deletes it, unless it was kept.
/// </summary>
public interface IIncomingPhoto : IDisposable
{
    /// <summary>
    /// The ID that the photo will have.
    /// </summary>
    Guid Id { get; }

    long Bytes { get; }

    byte[] Sha256 { get; }

    /// <summary>
    /// The first bytes, which tell the format.
    /// </summary>
    ReadOnlyMemory<byte> Header { get; }

    string FilePath { get; }
}
