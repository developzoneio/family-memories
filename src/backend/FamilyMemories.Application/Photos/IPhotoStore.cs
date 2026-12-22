using FamilyMemories.Domain.Photos;

namespace FamilyMemories.Application.Photos;

/// <summary>
/// The photos in the database.
/// </summary>
public interface IPhotoStore
{
    /// <summary>
    /// Saves the photo at once. It cannot be cancelled, because then nobody would know whether it was saved.
    /// </summary>
    Task AddAsync(Photo photo);

    Task<Photo?> FindAsync(Guid id, CancellationToken cancellationToken);

    /// <returns>Whether the photo is in a post, so that the whole family may see it.</returns>
    Task<bool> IsPostedAsync(Guid id, CancellationToken cancellationToken);

    /// <returns>The photos of one person, newest first, each with the post it is in.</returns>
    Task<IReadOnlyList<MyPhoto>> ListByUploaderAsync(Guid uploaderId, CancellationToken cancellationToken);

    /// <summary>
    /// Makes a failed photo wait for its renditions again, with all its tries. Changes nothing unless it has failed.
    /// </summary>
    Task RetryAsync(Guid id, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>
    /// Deletes the photo at once if the warning is still true, and its post too if it was the last photo. The post is
    /// locked first, so that two deletions at the same moment never leave an empty post. It cannot be cancelled,
    /// because its files are deleted next.
    /// </summary>
    /// <returns>Whether the photo existed.</returns>
    /// <exception cref="PhotoChangedException">The warning is no longer true. Nothing was deleted.</exception>
    Task<bool> DeleteAsync(Guid id, PhotoWarning expected);

    Task<(long Originals, long Renditions)> SumBytesAsync(CancellationToken cancellationToken);
}
