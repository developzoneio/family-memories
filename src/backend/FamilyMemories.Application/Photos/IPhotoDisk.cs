namespace FamilyMemories.Application.Photos;

/// <summary>
/// The disk that holds the photos (SPEC-005 plan §5, DEC-512). Tests replace it, so that no test fills a real disk.
/// </summary>
public interface IPhotoDisk
{
    /// <returns>The free space on the disk that holds the photos.</returns>
    long GetFreeBytes();
}
