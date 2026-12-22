using System.Net;
using FamilyMemories.Domain.Posts;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using FamilyMemories.IntegrationTests.Posts;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// Deleting a photo after the warning the page showed: not posted, also gone from its post, or the last one of its
/// post (SPEC-007 AT-709, FR-709; plan §5).
/// </summary>
public sealed class DeletePostedPhotoTests : IClassFixture<MigratedDatabase>, IDisposable
{
    private readonly MigratedDatabase _database;
    private readonly TestClock _clock = new();
    private readonly ApiFactory _factory;
    private readonly Uploads _uploads;
    private readonly TestPosts _posts;
    private readonly ReadyPhotos _ready;

    public DeletePostedPhotoTests(MigratedDatabase database)
    {
        _database = database;
        _factory = new ApiFactory(database.ConnectionString)
        {
            Clock = _clock,
            PasswordHasher = new FakePasswordHasher(),
        };
        _uploads = new Uploads(_factory, new People(database, _clock));
        _posts = new TestPosts(database, _clock);
        _ready = new ReadyPhotos(_factory, _uploads, database);
    }

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public void Dispose()
    {
        _factory.Dispose();
    }

    [Fact]
    public async Task Delete_PostedPhotos_NeedTheRightWarningAndTheLastTakesThePost()
    {
        var (uploaderId, uploader) = await _uploads.EnterAsync();
        using var _ = uploader;
        var first = await _ready.StoreAsync(uploader);
        var second = await _ready.StoreAsync(uploader);
        var postId = await _posts.AddAsync(first, second);
        await using (var context = _database.CreateContext())
        {
            var now = _clock.GetUtcNow();
            context.Comments.Add(Comment.Create(postId, uploaderId, Guid.NewGuid(), "Invented comment", now));
            context.Reactions.Add(new Reaction(postId, uploaderId, ReactionKind.Laugh, now));
            await context.SaveChangesAsync(Cancellation);
        }

        Assert.Equal(HttpStatusCode.NoContent, await DeleteAsync(uploader, first, "posted"));
        Assert.False(await PhotoExistsAsync(first));
        Assert.DoesNotContain(
            _uploads.FindFiles("originals").Concat(_uploads.FindFiles("renditions")),
            file => file.Contains(first.ToString(), StringComparison.Ordinal));
        Assert.Equal([second], await GetPhotoIdsAsync(postId));

        // The second is the last one now, and the warnings for a photo in a post with others are out of date
        foreach (var expected in new[] { "posted", null, "unposted" })
        {
            using var response = await SendDeleteAsync(uploader, second, expected);
            await _uploads.AssertRefusedAsync(response, HttpStatusCode.Conflict, "photo_changed");
        }

        Assert.True(await PhotoExistsAsync(second));
        Assert.Equal([second], await GetPhotoIdsAsync(postId));

        Assert.Equal(HttpStatusCode.NoContent, await DeleteAsync(uploader, second, "last"));
        Assert.False(await PhotoExistsAsync(second));
        await using (var context = _database.CreateContext())
        {
            Assert.False(await context.Posts.AnyAsync(post => post.Id == postId, Cancellation));
            Assert.False(await context.Comments.AnyAsync(comment => comment.PostId == postId, Cancellation));
            Assert.False(await context.Reactions.AnyAsync(reaction => reaction.PostId == postId, Cancellation));
        }
    }

    [Fact]
    public async Task Delete_UnpostedPhoto_NeedsNoWarningOfAPost()
    {
        var (_, uploader) = await _uploads.EnterAsync();
        using var _ = uploader;
        var id = await _ready.StoreAsync(uploader);

        foreach (var expected in new[] { "posted", "last" })
        {
            using var response = await SendDeleteAsync(uploader, id, expected);
            await _uploads.AssertRefusedAsync(response, HttpStatusCode.Conflict, "photo_changed");
        }

        Assert.True(await PhotoExistsAsync(id));
        Assert.Equal(HttpStatusCode.NoContent, await DeleteAsync(uploader, id, expected: null));
        Assert.False(await PhotoExistsAsync(id));
    }

    [Fact]
    public async Task Delete_PostedPhotoOfSomeoneElse_IsNotFoundForAMemberButWorksForTheAdmin()
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (_, uploader) = await _uploads.EnterAsync();
        using var _ = uploader;
        var (_, other) = await _uploads.EnterAsync();
        using var __ = other;
        var id = await _ready.StoreAsync(uploader);
        var postId = await _posts.AddAsync(id);

        Assert.Equal(HttpStatusCode.NotFound, await DeleteAsync(other, id, "last"));
        Assert.True(await PhotoExistsAsync(id));

        Assert.Equal(HttpStatusCode.NoContent, await DeleteAsync(admin, id, "last"));
        Assert.False(await PhotoExistsAsync(id));
        await using var context = _database.CreateContext();
        Assert.False(await context.Posts.AnyAsync(post => post.Id == postId, Cancellation));
    }

    [Theory]
    [InlineData("gone")]
    [InlineData("1")]
    public async Task Delete_WithAnUnknownWarning_IsRefusedAndDeletesNothing(string expected)
    {
        var (_, uploader) = await _uploads.EnterAsync();
        using var _ = uploader;
        var id = await _ready.StoreAsync(uploader);

        Assert.Equal(HttpStatusCode.BadRequest, await DeleteAsync(uploader, id, expected));

        Assert.True(await PhotoExistsAsync(id));
    }

    [Fact]
    public async Task Delete_LastTwoPhotosAtTheSameMoment_LeavesNoEmptyPost()
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (_, uploader) = await _uploads.EnterAsync();
        using var _ = uploader;
        var first = await _ready.StoreAsync(uploader);
        var second = await _ready.StoreAsync(uploader);
        var postId = await _posts.AddAsync(first, second);
        HttpStatusCode[] statuses;

        // Both see a post of two photos, and both wait for the post until it is let go
        await using (var holder = _database.CreateContext())
        {
            await using var transaction = await holder.Database.BeginTransactionAsync(Cancellation);
            await holder.Database.ExecuteSqlAsync($"SELECT FROM posts WHERE id = {postId} FOR UPDATE", Cancellation);
            var deletions = new[] { DeleteAsync(uploader, first, "posted"), DeleteAsync(admin, second, "posted") };
            await _uploads.WaitUntilAsync(
                async () => await CountWaitingForALockAsync() == 2, "both deletions wait for the post");
            await transaction.CommitAsync(Cancellation);
            statuses = await Task.WhenAll(deletions);
        }

        Assert.Equal([HttpStatusCode.NoContent, HttpStatusCode.Conflict], statuses.Order());
        var left = Assert.Single(await GetPhotoIdsAsync(postId));
        Assert.True(await PhotoExistsAsync(left));
        using var response = await uploader.SendAsync(HttpMethod.Get, $"/api/posts/{postId}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private Task<HttpResponseMessage> SendDeleteAsync(Device device, Guid id, string? expected)
    {
        var query = expected is null ? string.Empty : $"?expected={expected}";
        return device.SendAsync(HttpMethod.Delete, $"{Uploads.PATH}/{id}{query}");
    }

    private async Task<HttpStatusCode> DeleteAsync(Device device, Guid id, string? expected)
    {
        using var response = await SendDeleteAsync(device, id, expected);
        return response.StatusCode;
    }

    private async Task<bool> PhotoExistsAsync(Guid id)
    {
        await using var context = _database.CreateContext();
        return await context.Photos.AnyAsync(photo => photo.Id == id, Cancellation);
    }

    private async Task<List<Guid>> GetPhotoIdsAsync(Guid postId)
    {
        await using var context = _database.CreateContext();
        return await context.PostPhotos.Where(link => link.PostId == postId)
            .OrderBy(link => link.Position).Select(link => link.PhotoId).ToListAsync(Cancellation);
    }

    private async Task<int> CountWaitingForALockAsync()
    {
        await using var context = _database.CreateContext();
        return await context.Database
            .SqlQuery<int>($"""
                SELECT count(*)::int AS "Value" FROM pg_stat_activity
                WHERE datname = current_database() AND wait_event_type = 'Lock'
                """)
            .SingleAsync(Cancellation);
    }
}
