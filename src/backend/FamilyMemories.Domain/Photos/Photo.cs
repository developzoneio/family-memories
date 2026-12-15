namespace FamilyMemories.Domain.Photos;

/// <summary>
/// One photo whose original is stored (SPEC-005 plan §3). The name of the file it came from is not kept (DEC-507).
/// </summary>
public sealed class Photo
{
    private Photo(
        Guid id,
        Guid uploaderId,
        DateTimeOffset createdAt,
        PhotoFormat originalFormat,
        long originalBytes,
        byte[] originalSha256)
    {
        Id = id;
        UploaderId = uploaderId;
        CreatedAt = createdAt;
        OriginalFormat = originalFormat;
        OriginalBytes = originalBytes;
        OriginalSha256 = originalSha256;
    }

    /// <summary>
    /// Records a stored original, whose renditions are to be made at once.
    /// </summary>
    /// <param name="id">The ID under which the file was received, which also names its files.</param>
    public static Photo Store(
        Guid id, Guid uploaderId, PhotoFormat format, long bytes, byte[] sha256, DateTimeOffset now)
    {
        return new Photo(id, uploaderId, now, format, bytes, sha256)
        {
            State = PhotoState.Processing,
            NextAttemptAt = now,
        };
    }

    public Guid Id { get; private set; }

    public Guid UploaderId { get; private set; }

    /// <summary>
    /// When the original was stored.
    /// </summary>
    public DateTimeOffset CreatedAt { get; private set; }

    /// <summary>
    /// From the content of the file, never from its name.
    /// </summary>
    public PhotoFormat OriginalFormat { get; private set; }

    public long OriginalBytes { get; private set; }

    public byte[] OriginalSha256 { get; private set; }

    /// <summary>
    /// The width of the photo turned upright, known once its renditions are made.
    /// </summary>
    public int? Width { get; private set; }

    /// <summary>
    /// The height of the photo turned upright, known once its renditions are made.
    /// </summary>
    public int? Height { get; private set; }

    /// <summary>
    /// The size of both renditions together.
    /// </summary>
    public long? RenditionsBytes { get; private set; }

    public PhotoState State { get; private set; }

    /// <summary>
    /// How many tries at making the renditions have failed.
    /// </summary>
    public int Attempts { get; private set; }

    /// <summary>
    /// When the next try is due. Empty when there is none to come.
    /// </summary>
    public DateTimeOffset? NextAttemptAt { get; private set; }

    /// <summary>
    /// Until when a running try keeps the photo to itself.
    /// </summary>
    public DateTimeOffset? LockedUntil { get; private set; }

    /// <summary>
    /// A short code, never image data or a file name.
    /// </summary>
    public string? Failure { get; private set; }
}
