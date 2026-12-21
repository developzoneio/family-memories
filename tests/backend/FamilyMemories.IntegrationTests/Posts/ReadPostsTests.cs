using System.Net;
using System.Text.Json;
using FamilyMemories.Domain.Photos;
using FamilyMemories.Domain.Posts;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using FamilyMemories.IntegrationTests.Photos;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Posts;

/// <summary>
/// Reading posts (SPEC-007 AT-705, AT-717, NFR-701; plan §5, DEC-704, DEC-710).
/// </summary>
public sealed class ReadPostsTests : IClassFixture<MigratedDatabase>, IAsyncLifetime
{
    private const string PATH = "/api/posts";
    private const int PAGE_SIZE = 10;
    private const string CAPTION = "Invented caption: Trung thu ở Huế 🏮";
    private const string AUTHOR_NAME = "Invented Aunt Lan";

    private static readonly byte[] _sha256 = new byte[32];

    private readonly MigratedDatabase _database;
    private readonly TestClock _clock = new();
    private readonly QueryCounter _queries = new();
    private readonly ApiFactory _factory;
    private readonly People _people;
    private readonly Uploads _uploads;

    public ReadPostsTests(MigratedDatabase database)
    {
        _database = database;
        _factory = new ApiFactory(database.ConnectionString)
        {
            Clock = _clock,
            PasswordHasher = new FakePasswordHasher(),
            Queries = _queries,
        };
        _people = new People(database, _clock);
        _uploads = new Uploads(_factory, _people);
    }

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        // The tests of this class share a database, and each of them lists all posts
        await using var context = _database.CreateContext();
        await context.Posts.ExecuteDeleteAsync(Cancellation);
    }

    public ValueTask DisposeAsync()
    {
        _factory.Dispose();
        return ValueTask.CompletedTask;
    }

    [Fact]
    public async Task List_PostsOfSeveralPeople_NewestPostedFirstWhateverTheirDates()
    {
        var (aunt, device) = await _uploads.EnterAsync();
        using var _ = device;
        var (uncle, _) = await _people.AddAsync();
        var first = await AddPostAsync(aunt, date: new DateOnly(2029, 12, 31));
        var second = await AddPostAsync(uncle, date: new DateOnly(2020, 5, 5));
        var third = await AddPostAsync(aunt, date: new DateOnly(2025, 3, 3));

        var posts = GetPosts(await ListAsync(device));

        Assert.Equal([third, second, first], posts.Select(post => post.GetProperty("id").GetGuid()));
        Assert.Equal(
            ["2025-03-03", "2020-05-05", "2029-12-31"], posts.Select(post => post.GetProperty("date").GetString()));
    }

    [Fact]
    public async Task ListAndFind_Post_HoldsAllItsParts()
    {
        var (aunt, _) = await _people.AddAsync();
        await RenameAsync(aunt, AUTHOR_NAME);
        var (viewer, device) = await _uploads.EnterAsync();
        using var _ = device;
        var (cousin, _) = await _people.AddAsync();
        var (uncle, _) = await _people.AddAsync();
        var createdAt = _clock.GetUtcNow();
        var postId = await AddPostAsync(aunt, photoCount: 3, date: new DateOnly(2029, 9, 17), caption: CAPTION);
        var photoIds = await GetPhotoIdsAsync(postId);
        await ChangeAsync($"UPDATE photos SET state = 'Ready', width = 48, height = 64 WHERE id = {photoIds[1]}");
        await using (var context = _database.CreateContext())
        {
            var now = _clock.GetUtcNow();
            context.Comments.AddRange(
                Comment.Create(postId, viewer, Guid.NewGuid(), "Invented comment", now),
                Comment.Create(postId, aunt, Guid.NewGuid(), "Invented answer", now));
            context.Reactions.AddRange(
                new Reaction(postId, viewer, ReactionKind.Heart, now),
                new Reaction(postId, cousin, ReactionKind.Heart, now),
                new Reaction(postId, uncle, ReactionKind.Like, now));
            await context.SaveChangesAsync(Cancellation);
        }

        var post = Assert.Single(GetPosts(await ListAsync(device)));

        Assert.Equal(postId, post.GetProperty("id").GetGuid());
        Assert.Equal(AUTHOR_NAME, post.GetProperty("author").GetString());
        Assert.Equal(JsonValueKind.Null, post.GetProperty("isAuthorRevoked").ValueKind);
        Assert.Equal(createdAt, post.GetProperty("createdAt").GetDateTimeOffset());
        Assert.Equal("2029-09-17", post.GetProperty("date").GetString());
        Assert.Equal(CAPTION, post.GetProperty("caption").GetString());
        Assert.False(post.GetProperty("isEdited").GetBoolean());
        var photos = post.GetProperty("photos").EnumerateArray().ToList();
        Assert.Equal(photoIds, photos.Select(photo => photo.GetProperty("id").GetGuid()));
        Assert.Equal(
            ["Processing", "Ready", "Processing"], photos.Select(photo => photo.GetProperty("state").GetString()));
        Assert.Equal(48, photos[1].GetProperty("width").GetInt32());
        Assert.Equal(64, photos[1].GetProperty("height").GetInt32());
        Assert.Equal(2, post.GetProperty("commentCount").GetInt32());
        Assert.Equal(
            new Dictionary<string, int> { ["heart"] = 2, ["like"] = 1 },
            post.GetProperty("reactions").EnumerateObject()
                .ToDictionary(reaction => reaction.Name, reaction => reaction.Value.GetInt32()));
        Assert.Equal("heart", post.GetProperty("myReaction").GetString());
        Assert.False(post.GetProperty("canEdit").GetBoolean());
        Assert.False(post.GetProperty("canDelete").GetBoolean());
        Assert.Equal(post.GetRawText(), (await FindAsync(device, postId)).GetRawText());
    }

    [Theory]
    [InlineData(0)]
    [InlineData(PAGE_SIZE)]
    public async Task List_NoMoreThanOnePart_SaysThatNothingFollows(int count)
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        for (var number = 0; number < count; number++)
        {
            await AddPostAsync(author);
        }

        var page = await ListAsync(device);

        Assert.Equal(count, GetPosts(page).Length);
        Assert.Equal(JsonValueKind.Null, page.GetProperty("next").ValueKind);
    }

    [Fact]
    public async Task List_ManyPosts_ComesInPartsOfTen()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var ids = await AddPostsAsync(author, 25);

        var first = await ListAsync(device);
        var second = await ListAsync(device, GetNext(first));
        var third = await ListAsync(device, GetNext(second));

        Assert.Equal(ids.Take(10), GetIds(first));
        Assert.Equal(ids.Skip(10).Take(10), GetIds(second));
        Assert.Equal(ids.Skip(20), GetIds(third));
        Assert.Equal(JsonValueKind.Null, third.GetProperty("next").ValueKind);
    }

    [Fact]
    public async Task List_PostsMadeAndDeletedBetweenParts_NoneIsRepeatedOrMissing()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var ids = await AddPostsAsync(author, 15);
        var posts = new TestPosts(_database, _clock);

        var first = await ListAsync(device);

        // The last post shown, where the next part starts, and one that was not shown yet
        await AddPostAsync(author);
        await posts.DeleteAsync(ids[9]);
        await posts.DeleteAsync(ids[12]);
        var second = await ListAsync(device, GetNext(first));

        Assert.Equal(ids.Take(10), GetIds(first));
        Assert.Equal([ids[10], ids[11], ids[13], ids[14]], GetIds(second));
    }

    [Fact]
    public async Task List_PostsMadeAtTheSameMoment_ComeEachOnce()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var ids = new List<Guid>();
        for (var number = 0; number < 12; number++)
        {
            ids.Add(await AddPostAsync(author, advance: false));
        }

        var first = await ListAsync(device);
        var second = await ListAsync(device, GetNext(first));

        var all = GetIds(first).Concat(GetIds(second)).ToList();
        Assert.Equal(12, all.Distinct().Count());
        Assert.Equal(ids.Order(), all.Order());
    }

    [Theory]
    [InlineData("nonsense")]
    [InlineData("1893481200000000_not-an-id")]
    public async Task List_AfterSomethingElse_IsRefused(string after)
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;

        using var response = await device.SendAsync(HttpMethod.Get, $"{PATH}?after={Uri.EscapeDataString(after)}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task ListAndFind_PostWithoutPhotos_IsNeverShown()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var kept = await AddPostAsync(author);
        var emptied = await AddPostAsync(author, photoCount: 2);
        var photoIds = await GetPhotoIdsAsync(emptied);
        await using (var context = _database.CreateContext())
        {
            Assert.Equal(2, await context.Photos.Where(photo => photoIds.Contains(photo.Id))
                .ExecuteDeleteAsync(Cancellation));
        }

        Assert.Equal([kept], GetIds(await ListAsync(device)));
        using var response = await device.SendAsync(HttpMethod.Get, $"{PATH}/{emptied}");
        await _uploads.AssertRefusedAsync(response, HttpStatusCode.NotFound, "post_not_found");
    }

    [Fact]
    public async Task Find_UnknownPost_IsNotFound()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;

        using var response = await device.SendAsync(HttpMethod.Get, $"{PATH}/{Guid.NewGuid()}");

        await _uploads.AssertRefusedAsync(response, HttpStatusCode.NotFound, "post_not_found");
    }

    [Fact]
    public async Task List_PostOfARevokedPerson_KeepsTheirNameAndOnlyTheAdminSeesWhy()
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (aunt, auntDevice) = await _uploads.EnterAsync();
        using var _ = auntDevice;
        await RenameAsync(aunt, AUTHOR_NAME);
        var (uncle, _) = await _people.AddAsync();
        var (_, viewer) = await _uploads.EnterAsync();
        using var __ = viewer;
        var revokedPost = await AddPostAsync(aunt);
        var activePost = await AddPostAsync(uncle);

        await _people.RevokeAsync(aunt);

        var seenByMember = await ListByIdAsync(viewer);
        Assert.Equal(AUTHOR_NAME, seenByMember[revokedPost].GetProperty("author").GetString());
        Assert.All(
            seenByMember.Values,
            post => Assert.Equal(JsonValueKind.Null, post.GetProperty("isAuthorRevoked").ValueKind));
        var seenByAdmin = await ListByIdAsync(admin);
        Assert.Equal(AUTHOR_NAME, seenByAdmin[revokedPost].GetProperty("author").GetString());
        Assert.True(seenByAdmin[revokedPost].GetProperty("isAuthorRevoked").GetBoolean());
        Assert.False(seenByAdmin[activePost].GetProperty("isAuthorRevoked").GetBoolean());
        using var refused = await auntDevice.SendAsync(HttpMethod.Get, PATH);
        Assert.Equal(HttpStatusCode.Unauthorized, refused.StatusCode);
    }

    [Fact]
    public async Task ListAndFind_WhatThePersonMayDo_DependsOnWhoAsks()
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (author, authorDevice) = await _uploads.EnterAsync();
        using var _ = authorDevice;
        var (_, other) = await _uploads.EnterAsync();
        using var __ = other;
        var postId = await AddPostAsync(author);

        foreach (var (device, canEdit, canDelete) in new[]
        {
            (authorDevice, true, true),
            (other, false, false),
            (admin, false, true),
        })
        {
            var listed = Assert.Single(GetPosts(await ListAsync(device)));
            foreach (var post in new[] { listed, await FindAsync(device, postId) })
            {
                Assert.Equal(canEdit, post.GetProperty("canEdit").GetBoolean());
                Assert.Equal(canDelete, post.GetProperty("canDelete").GetBoolean());
            }
        }
    }

    [Fact]
    public async Task List_TenPosts_TakesAsManyQueriesAsOne()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var (cousin, _) = await _people.AddAsync();
        await AddPostAsync(author);
        var forOne = await CountQueriesAsync(device, expectedPosts: 1);

        for (var number = 0; number < 9; number++)
        {
            var postId = await AddPostAsync(number % 2 == 0 ? author : cousin, photoCount: 3);
            await using var context = _database.CreateContext();
            var now = _clock.GetUtcNow();
            context.Comments.Add(Comment.Create(postId, author, Guid.NewGuid(), "Invented comment", now));
            context.Reactions.Add(new Reaction(postId, cousin, ReactionKind.Wow, now));
            await context.SaveChangesAsync(Cancellation);
        }

        var forTen = await CountQueriesAsync(device, expectedPosts: 10);

        // At least the posts, their photos and their reactions: a count of nothing would prove nothing
        Assert.InRange(forOne, 3, 10);
        Assert.Equal(forOne, forTen);
    }

    private async Task<Guid> AddPostAsync(
        Guid authorId, int photoCount = 1, DateOnly? date = null, string? caption = null, bool advance = true)
    {
        var now = _clock.GetUtcNow();
        var post = Post.Create(authorId, Guid.NewGuid(), date, caption, now);
        var photos = Enumerable.Range(0, photoCount)
            .Select(_ => Photo.Store(Guid.CreateVersion7(now), authorId, PhotoFormat.Jpeg, bytes: 1_000, _sha256, now))
            .ToList();
        await using var context = _database.CreateContext();
        context.Photos.AddRange(photos);
        context.Posts.Add(post);
        await context.SaveChangesAsync(Cancellation);
        context.PostPhotos.AddRange(post.LinkPhotos(photos.Select(photo => photo.Id).ToList()));
        await context.SaveChangesAsync(Cancellation);
        if (advance == true)
        {
            _clock.Advance(TimeSpan.FromMinutes(1));
        }

        return post.Id;
    }

    /// <returns>Newest first.</returns>
    private async Task<List<Guid>> AddPostsAsync(Guid authorId, int count)
    {
        var ids = new List<Guid>();
        for (var number = 0; number < count; number++)
        {
            ids.Add(await AddPostAsync(authorId));
        }

        ids.Reverse();
        return ids;
    }

    private async Task<List<Guid>> GetPhotoIdsAsync(Guid postId)
    {
        await using var context = _database.CreateContext();
        return await context.PostPhotos.Where(link => link.PostId == postId)
            .OrderBy(link => link.Position).Select(link => link.PhotoId).ToListAsync(Cancellation);
    }

    private async Task<JsonElement> ListAsync(Device device, string? after = null)
    {
        var path = after is null ? PATH : $"{PATH}?after={Uri.EscapeDataString(after)}";
        using var response = await device.SendAsync(HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await _uploads.ReadAsync(response);
    }

    private async Task<Dictionary<Guid, JsonElement>> ListByIdAsync(Device device)
    {
        return GetPosts(await ListAsync(device)).ToDictionary(post => post.GetProperty("id").GetGuid());
    }

    private async Task<JsonElement> FindAsync(Device device, Guid id)
    {
        using var response = await device.SendAsync(HttpMethod.Get, $"{PATH}/{id}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await _uploads.ReadAsync(response);
    }

    private async Task<int> CountQueriesAsync(Device device, int expectedPosts)
    {
        // The first request may also note when the session was last used
        await ListAsync(device);
        _queries.Reset();

        var page = await ListAsync(device);

        var count = _queries.Count;
        Assert.Equal(expectedPosts, GetPosts(page).Length);
        return count;
    }

    private static JsonElement[] GetPosts(JsonElement page)
    {
        return page.GetProperty("posts").EnumerateArray().ToArray();
    }

    private static List<Guid> GetIds(JsonElement page)
    {
        return GetPosts(page).Select(post => post.GetProperty("id").GetGuid()).ToList();
    }

    private static string GetNext(JsonElement page)
    {
        var next = page.GetProperty("next").GetString();
        Assert.NotNull(next);
        return next;
    }

    private Task RenameAsync(Guid memberId, string name)
    {
        return ChangeAsync($"UPDATE members SET name = {name} WHERE id = {memberId}");
    }

    private async Task ChangeAsync(FormattableString sql)
    {
        await using var context = _database.CreateContext();
        Assert.Equal(1, await context.Database.ExecuteSqlAsync(sql, Cancellation));
    }
}
