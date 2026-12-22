using System.Net;
using System.Net.Http.Json;
using FamilyMemories.Domain.Posts;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using FamilyMemories.IntegrationTests.Photos;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Posts;

/// <summary>
/// Changing the caption and the date of a post (SPEC-007 AT-707, AT-717; plan §5).
/// </summary>
public sealed class ChangePostTests : IClassFixture<MigratedDatabase>, IDisposable
{
    private const string PATH = "/api/posts";
    private const string CAPTION = "Invented caption: Hội An về đêm 🏮";

    // The day of posting, and the day in Vietnam where the clock of these tests starts at 07:00
    private const string POSTED_ON = "2030-01-01";

    private readonly MigratedDatabase _database;
    private readonly TestClock _clock = new();
    private readonly ApiFactory _factory;
    private readonly People _people;
    private readonly Uploads _uploads;
    private readonly TestPosts _posts;

    public ChangePostTests(MigratedDatabase database)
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
    }

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public void Dispose()
    {
        _factory.Dispose();
    }

    [Fact]
    public async Task Change_ByTheAuthor_AnswersWithTheChangedPost()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await AddPostAsync(device);
        _clock.Advance(TimeSpan.FromHours(1));

        using var response = await ChangeAsync(device, postId, new { caption = $" {CAPTION} ", date = "2029-08-15" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var post = await _uploads.ReadAsync(response);
        Assert.Equal(postId, post.GetProperty("id").GetGuid());
        Assert.Equal(CAPTION, post.GetProperty("caption").GetString());
        Assert.Equal("2029-08-15", post.GetProperty("date").GetString());
        Assert.True(post.GetProperty("isEdited").GetBoolean());
        Assert.True(post.GetProperty("canEdit").GetBoolean());
        var stored = await FindAsync(postId);
        Assert.Equal(CAPTION, stored.Caption);
        Assert.Equal(new DateOnly(2029, 8, 15), stored.Date);
        Assert.Equal(_clock.GetUtcNow(), stored.EditedAt);
    }

    [Fact]
    public async Task Change_ToWhatItIs_IsNotAnEdit()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await AddPostAsync(device);

        using var response = await ChangeAsync(device, postId, new { caption = " ", date = POSTED_ON });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.False((await _uploads.ReadAsync(response)).GetProperty("isEdited").GetBoolean());
        Assert.Null((await FindAsync(postId)).EditedAt);
    }

    [Fact]
    public async Task Change_BySomeoneElseOrTheAdmin_IsRefusedAndChangesNothing()
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (_, author) = await _uploads.EnterAsync();
        using var _ = author;
        var (_, other) = await _uploads.EnterAsync();
        using var __ = other;
        var postId = await AddPostAsync(author);

        foreach (var device in new[] { other, admin })
        {
            using var response = await ChangeAsync(device, postId, new { caption = CAPTION, date = "2029-08-15" });

            Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
            Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        }

        await AssertUnchangedAsync(postId);
    }

    [Fact]
    public async Task Change_AgainstARule_IsRefusedAndChangesNothing()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await AddPostAsync(device);

        using (var response = await ChangeAsync(
            device, postId, new { caption = new string('a', Post.MAX_CAPTION_LENGTH + 1), date = POSTED_ON }))
        {
            await _uploads.AssertRefusedAsync(response, HttpStatusCode.BadRequest, "caption_too_long");
        }

        using (var response = await ChangeAsync(device, postId, new { caption = CAPTION, date = "2030-01-02" }))
        {
            await _uploads.AssertRefusedAsync(response, HttpStatusCode.BadRequest, "date_in_future");
        }

        using (var response = await ChangeAsync(device, postId, new { caption = CAPTION }))
        {
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        }

        await AssertUnchangedAsync(postId);
    }

    [Fact]
    public async Task Change_UnknownPostOrPostWithoutPhotos_IsNotFound()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var photoId = await _uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        var emptied = await _posts.AddAsync(photoId);
        await using (var context = _database.CreateContext())
        {
            Assert.Equal(1, await context.Photos.Where(photo => photo.Id == photoId).ExecuteDeleteAsync(Cancellation));
        }

        foreach (var postId in new[] { Guid.NewGuid(), emptied })
        {
            using var response = await ChangeAsync(device, postId, new { caption = CAPTION, date = POSTED_ON });

            await _uploads.AssertRefusedAsync(response, HttpStatusCode.NotFound, "post_not_found");
        }
    }

    [Fact]
    public async Task Change_ByARevokedAuthor_IsRefusedAndChangesNothing()
    {
        var (authorId, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await AddPostAsync(device);
        await _people.RevokeAsync(authorId);

        using var response = await ChangeAsync(device, postId, new { caption = CAPTION, date = "2029-08-15" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        await AssertUnchangedAsync(postId);
    }

    /// <returns>A post of one new photo, without a caption, dated <see cref="POSTED_ON"/>.</returns>
    private async Task<Guid> AddPostAsync(Device device)
    {
        return await _posts.AddAsync(await _uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg()));
    }

    private Task<HttpResponseMessage> ChangeAsync(Device device, Guid postId, object body)
    {
        return device.SendAsync(HttpMethod.Patch, $"{PATH}/{postId}", JsonContent.Create(body));
    }

    private async Task<Post> FindAsync(Guid postId)
    {
        await using var context = _database.CreateContext();
        return await context.Posts.AsNoTracking().SingleAsync(post => post.Id == postId, Cancellation);
    }

    private async Task AssertUnchangedAsync(Guid postId)
    {
        var stored = await FindAsync(postId);
        Assert.Null(stored.Caption);
        Assert.Equal(DateOnly.Parse(POSTED_ON, System.Globalization.CultureInfo.InvariantCulture), stored.Date);
        Assert.Null(stored.EditedAt);
    }
}
