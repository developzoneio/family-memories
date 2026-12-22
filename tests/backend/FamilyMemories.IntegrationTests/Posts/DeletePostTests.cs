using System.Net;
using System.Security.Cryptography;
using System.Text.Json;
using FamilyMemories.Domain.Posts;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using FamilyMemories.IntegrationTests.Photos;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Posts;

/// <summary>
/// Deleting a post, with or without its photos (SPEC-007 AT-708, AT-715, AT-717, AT-722; plan §5).
/// </summary>
public sealed class DeletePostTests : IClassFixture<MigratedDatabase>, IDisposable
{
    private const string PATH = "/api/posts";

    private readonly MigratedDatabase _database;
    private readonly TestClock _clock = new();
    private readonly ApiFactory _factory;
    private readonly People _people;
    private readonly Uploads _uploads;
    private readonly TestPosts _posts;
    private readonly ReadyPhotos _ready;

    public DeletePostTests(MigratedDatabase database)
    {
        _database = database;
        _factory = new ApiFactory(database.ConnectionString)
        {
            Clock = _clock,
            PasswordHasher = new FakePasswordHasher(),
        };
        _people = new People(database, _clock);
        _uploads = new Uploads(_factory, _people);
        _posts = new TestPosts(database, _clock);
        _ready = new ReadyPhotos(_factory, _uploads, database);
    }

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public void Dispose()
    {
        _factory.Dispose();
    }

    [Fact]
    public async Task Delete_ByTheAuthorAndByTheAdmin_KeepsThePhotosForTheirUploaderOnly()
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (_, author) = await _uploads.EnterAsync();
        using var _ = author;
        var (otherId, other) = await _uploads.EnterAsync();
        using var __ = other;

        foreach (var deleter in new[] { author, admin })
        {
            var photoIds = new[] { await _ready.StoreAsync(author), await _ready.StoreAsync(author) };
            var postId = await AddPostWithCommentAndReactionAsync(otherId, photoIds);

            Assert.Equal(HttpStatusCode.NoContent, await DeleteAsync(deleter, postId));

            await using (var context = _database.CreateContext())
            {
                Assert.False(await context.Posts.AnyAsync(post => post.Id == postId, Cancellation));
                Assert.False(await context.Comments.AnyAsync(comment => comment.PostId == postId, Cancellation));
                Assert.False(await context.Reactions.AnyAsync(reaction => reaction.PostId == postId, Cancellation));
                foreach (var photo in await context.Photos.AsNoTracking()
                    .Where(photo => photoIds.Contains(photo.Id)).ToListAsync(Cancellation))
                {
                    var original = await File.ReadAllBytesAsync(FindOriginal(photo.Id), Cancellation);
                    Assert.Equal(photo.OriginalSha256, SHA256.HashData(original));
                }
            }

            var mine = await ListMineAsync(author);
            foreach (var photoId in photoIds)
            {
                Assert.Equal(JsonValueKind.Null, mine[photoId].GetProperty("postId").ValueKind);
                Assert.Equal(HttpStatusCode.OK, await GetSmallAsync(author, photoId));
                Assert.Equal(HttpStatusCode.NotFound, await GetSmallAsync(other, photoId));
                Assert.Equal(HttpStatusCode.NotFound, await GetSmallAsync(admin, photoId));
            }
        }
    }

    [Fact]
    public async Task Delete_BySomeoneElse_IsRefusedAndDeletesNothing()
    {
        var (_, author) = await _uploads.EnterAsync();
        using var _ = author;
        var (_, other) = await _uploads.EnterAsync();
        using var __ = other;
        var postId = await _posts.AddAsync(await _ready.StoreAsync(author));

        using var response = await other.SendAsync(HttpMethod.Delete, $"{PATH}/{postId}");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.True(await ExistsAsync(postId));
    }

    [Fact]
    public async Task Delete_Again_IsNotFound()
    {
        var (_, author) = await _uploads.EnterAsync();
        using var _ = author;
        var postId = await _posts.AddAsync(await _ready.StoreAsync(author));
        Assert.Equal(HttpStatusCode.NoContent, await DeleteAsync(author, postId));

        using var response = await author.SendAsync(HttpMethod.Delete, $"{PATH}/{postId}");

        await _uploads.AssertRefusedAsync(response, HttpStatusCode.NotFound, "post_not_found");
    }

    [Fact]
    public async Task Delete_WithPhotosByTheAuthor_IsRefusedAndDeletesNothing()
    {
        var (_, author) = await _uploads.EnterAsync();
        using var _ = author;
        var photoId = await _ready.StoreAsync(author);
        var postId = await _posts.AddAsync(photoId);

        Assert.Equal(HttpStatusCode.Forbidden, await DeleteAsync(author, postId, "?photos=delete"));

        Assert.True(await ExistsAsync(postId));
        Assert.True(await PhotoExistsAsync(photoId));
    }

    [Fact]
    public async Task Delete_WithPhotosByTheAdminOfAnAuthorWithAccess_IsRefusedAndDeletesNothing()
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (authorId, author) = await _uploads.EnterAsync();
        using var _ = author;
        var stillActive = await _posts.AddAsync(await _ready.StoreAsync(author));
        var givenBack = await _posts.AddAsync(await _ready.StoreAsync(author));

        using (var response = await admin.SendAsync(HttpMethod.Delete, $"{PATH}/{stillActive}?photos=delete"))
        {
            await _uploads.AssertRefusedAsync(response, HttpStatusCode.Conflict, "author_has_access");
        }

        // Revoked, and then given access again before the Admin deletes the post
        await _people.RevokeAsync(authorId);
        await _people.ReplaceLinkAsync(authorId);
        using (var response = await admin.SendAsync(HttpMethod.Delete, $"{PATH}/{givenBack}?photos=delete"))
        {
            await _uploads.AssertRefusedAsync(response, HttpStatusCode.Conflict, "author_has_access");
        }

        Assert.True(await ExistsAsync(stillActive));
        Assert.True(await ExistsAsync(givenBack));
        Assert.Equal(2, _uploads.FindFiles("originals").Length);
    }

    [Fact]
    public async Task Delete_WithPhotosByTheAdminOfARevokedAuthor_RemovesTheirRowsAndFiles()
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (authorId, author) = await _uploads.EnterAsync();
        using var _ = author;
        var photoIds = new[] { await _ready.StoreAsync(author), await _ready.StoreAsync(author) };
        var kept = await _ready.StoreAsync(author);
        var postId = await AddPostWithCommentAndReactionAsync(authorId, photoIds);
        await _people.RevokeAsync(authorId);

        Assert.Equal(HttpStatusCode.NoContent, await DeleteAsync(admin, postId, "?photos=delete"));

        Assert.False(await ExistsAsync(postId));
        foreach (var photoId in photoIds)
        {
            Assert.False(await PhotoExistsAsync(photoId));
        }

        Assert.True(await PhotoExistsAsync(kept));
        var files = _uploads.FindFiles("originals").Concat(_uploads.FindFiles("renditions")).ToList();
        Assert.Equal(3, files.Count);
        Assert.All(files, file => Assert.Contains(kept.ToString(), file, StringComparison.Ordinal));
    }

    [Fact]
    public async Task Delete_ByTheAdminOfARevokedAuthorByDefault_KeepsThePhotos()
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (authorId, author) = await _uploads.EnterAsync();
        using var _ = author;
        var photoId = await _ready.StoreAsync(author);
        var postId = await _posts.AddAsync(photoId);
        await _people.RevokeAsync(authorId);

        Assert.Equal(HttpStatusCode.NoContent, await DeleteAsync(admin, postId));

        Assert.False(await ExistsAsync(postId));
        Assert.True(await PhotoExistsAsync(photoId));
        Assert.Single(_uploads.FindFiles("originals"));
    }

    [Theory]
    [InlineData("?photos=all")]
    [InlineData("?photos=1")]
    public async Task Delete_WithAnUnknownChoice_IsRefusedAndDeletesNothing(string query)
    {
        var (_, author) = await _uploads.EnterAsync();
        using var _ = author;
        var postId = await _posts.AddAsync(await _ready.StoreAsync(author));

        Assert.Equal(HttpStatusCode.BadRequest, await DeleteAsync(author, postId, query));

        Assert.True(await ExistsAsync(postId));
    }

    [Fact]
    public async Task Delete_ByARevokedAuthor_IsRefusedAndDeletesNothing()
    {
        var (authorId, author) = await _uploads.EnterAsync();
        using var _ = author;
        var postId = await _posts.AddAsync(await _ready.StoreAsync(author));
        await _people.RevokeAsync(authorId);

        Assert.Equal(HttpStatusCode.Unauthorized, await DeleteAsync(author, postId));

        Assert.True(await ExistsAsync(postId));
    }

    private async Task<Guid> AddPostWithCommentAndReactionAsync(Guid memberId, Guid[] photoIds)
    {
        var postId = await _posts.AddAsync(photoIds);
        await using var context = _database.CreateContext();
        var now = _clock.GetUtcNow();
        context.Comments.Add(Comment.Create(postId, memberId, Guid.NewGuid(), "Invented comment", now));
        context.Reactions.Add(new Reaction(postId, memberId, ReactionKind.Heart, now));
        await context.SaveChangesAsync(Cancellation);
        return postId;
    }

    private async Task<HttpStatusCode> DeleteAsync(Device device, Guid postId, string query = "")
    {
        using var response = await device.SendAsync(HttpMethod.Delete, $"{PATH}/{postId}{query}");
        return response.StatusCode;
    }

    private async Task<HttpStatusCode> GetSmallAsync(Device device, Guid photoId)
    {
        using var response = await device.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{photoId}/small");
        return response.StatusCode;
    }

    private async Task<Dictionary<Guid, JsonElement>> ListMineAsync(Device device)
    {
        using var response = await device.SendAsync(HttpMethod.Get, Uploads.MINE_PATH);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await _uploads.ReadAsync(response)).EnumerateArray()
            .ToDictionary(photo => photo.GetProperty("id").GetGuid());
    }

    private string FindOriginal(Guid photoId)
    {
        return Assert.Single(
            _uploads.FindFiles("originals"),
            file => Path.GetFileNameWithoutExtension(file) == photoId.ToString());
    }

    private async Task<bool> ExistsAsync(Guid postId)
    {
        await using var context = _database.CreateContext();
        return await context.Posts.AnyAsync(post => post.Id == postId, Cancellation);
    }

    private async Task<bool> PhotoExistsAsync(Guid photoId)
    {
        await using var context = _database.CreateContext();
        return await context.Photos.AnyAsync(photo => photo.Id == photoId, Cancellation);
    }
}
