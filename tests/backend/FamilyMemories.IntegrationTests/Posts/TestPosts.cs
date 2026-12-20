using FamilyMemories.Domain.Posts;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Posts;

/// <summary>
/// Puts photos into posts directly in the database of a test.
/// </summary>
public sealed class TestPosts(MigratedDatabase database, TimeProvider clock)
{
    // PostgreSQL gives up after this many milliseconds instead of waiting for a lock
    private const string LOCK_TIMEOUT = "-c lock_timeout=3000";

    /// <summary>
    /// Fails if it has to wait for a lock on one of the photos.
    /// </summary>
    /// <returns>The ID of a new post by the uploader of the first photo.</returns>
    public async Task<Guid> AddAsync(params Guid[] photoIds)
    {
        var connection = database.CreateConnectionString();
        connection.Options = LOCK_TIMEOUT;
        await using var context = database.CreateContext(connection.ConnectionString);
        var first = await context.Photos.AsNoTracking()
            .SingleAsync(photo => photo.Id == photoIds[0], TestContext.Current.CancellationToken);
        var now = clock.GetUtcNow();
        var post = Post.Create(
            first.UploaderId, Guid.NewGuid(), DateOnly.FromDateTime(now.UtcDateTime), caption: null, now);
        context.Posts.Add(post);
        context.PostPhotos.AddRange(photoIds.Select((id, position) => new PostPhoto(id, post.Id, position)));
        await context.SaveChangesAsync(TestContext.Current.CancellationToken);
        return post.Id;
    }

    public async Task DeleteAsync(Guid id)
    {
        await using var context = database.CreateContext();
        Assert.Equal(1, await context.Posts.Where(post => post.Id == id)
            .ExecuteDeleteAsync(TestContext.Current.CancellationToken));
    }
}
