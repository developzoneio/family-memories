using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.Infrastructure.Persistence;

/// <summary>
/// The locks for what people add to a post. A static class only because C# requires one for extension methods (Backend
/// Design CON-05).
/// </summary>
internal static class PostLockExtensions
{
    /// <summary>
    /// Keeps the post until the transaction ends, and lets this person add one thing at a time: the same request again
    /// waits here and then sees what the first has saved. Others are not kept waiting.
    /// </summary>
    /// <returns>Whether the post exists and has photos.</returns>
    public static async Task<bool> LockPostForAsync(
        this FamilyMemoriesDbContext context, Guid postId, Guid memberId, CancellationToken cancellationToken)
    {
        // The post before the person, as the deletion of a post locks them. The other way round, an author who comments
        // while the Admin deletes the post would wait for the deletion, and the deletion for them (SPEC-007 plan §5).
        var locked = await context.Database
            .SqlQuery<Guid>($"SELECT id AS \"Value\" FROM posts WHERE id = {postId} FOR KEY SHARE")
            .ToListAsync(cancellationToken);
        if (locked.Count == 0 || await context.HasPhotosAsync(postId, cancellationToken) == false)
        {
            return false;
        }

        await context.Database.ExecuteSqlAsync(
            $"SELECT FROM members WHERE id = {memberId} FOR NO KEY UPDATE", cancellationToken);
        return true;
    }

    /// <returns>Whether the post is shown. One that does not exist or has no photos left is not.</returns>
    public static Task<bool> HasPhotosAsync(
        this FamilyMemoriesDbContext context, Guid postId, CancellationToken cancellationToken)
    {
        return context.PostPhotos.AnyAsync(link => link.PostId == postId, cancellationToken);
    }
}
