using System.Globalization;

namespace FamilyMemories.Domain.Photos;

/// <summary>
/// Where the files of a photo are, inside the photo folder (SPEC-005 plan §4). Nothing a person typed or named is ever
/// part of a path.
/// </summary>
public sealed class PhotoPaths
{
    public const string INCOMING_FOLDER = "incoming";
    public const string ORIGINALS_FOLDER = "originals";
    public const string RENDITIONS_FOLDER = "renditions";

    /// <summary>
    /// Where a file is until it is complete and checked.
    /// </summary>
    public string GetIncoming(Guid id)
    {
        return $"{INCOMING_FOLDER}/{id}";
    }

    public string GetOriginal(Guid id, DateTimeOffset createdAt, PhotoFormat format)
    {
        return $"{ORIGINALS_FOLDER}/{GetMonth(createdAt)}/{id}.{GetExtension(format)}";
    }

    public string GetSmallRendition(Guid id, DateTimeOffset createdAt)
    {
        return $"{RENDITIONS_FOLDER}/{GetMonth(createdAt)}/{id}-s.webp";
    }

    public string GetMediumRendition(Guid id, DateTimeOffset createdAt)
    {
        return $"{RENDITIONS_FOLDER}/{GetMonth(createdAt)}/{id}-m.webp";
    }

    public string GetLargeRendition(Guid id, DateTimeOffset createdAt)
    {
        return $"{RENDITIONS_FOLDER}/{GetMonth(createdAt)}/{id}-l.webp";
    }

    private string GetMonth(DateTimeOffset createdAt)
    {
        // Not in the culture of the computer, whose calendar or separator can be another one
        return createdAt.UtcDateTime.ToString("yyyy'/'MM", CultureInfo.InvariantCulture);
    }

    private string GetExtension(PhotoFormat format)
    {
        return format switch
        {
            PhotoFormat.Jpeg => "jpg",
            PhotoFormat.Png => "png",
            PhotoFormat.Heic => "heic",
            _ => throw new ArgumentOutOfRangeException(nameof(format), format, message: null),
        };
    }
}
