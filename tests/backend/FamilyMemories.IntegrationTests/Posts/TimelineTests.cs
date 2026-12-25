using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FamilyMemories.Domain.Photos;
using FamilyMemories.Domain.Posts;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using FamilyMemories.IntegrationTests.Photos;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Posts;

/// <summary>
/// The timeline: posts by their date, and the months that have photos (SPEC-007 AT-711, AT-716; plan §5, DEC-704,
/// DEC-706).
/// </summary>
public sealed class TimelineTests : IClassFixture<MigratedDatabase>, IAsyncLifetime
{
    private const string PATH = "/api/timeline";
    private const string MONTHS_PATH = "/api/timeline/months";
    private const int PAGE_SIZE = 20;

    private static readonly byte[] _sha256 = new byte[32];

    private readonly MigratedDatabase _database;
    private readonly TestClock _clock = new();
    private readonly QueryCounter _queries = new();
    private readonly ApiFactory _factory;
    private readonly People _people;
    private readonly Uploads _uploads;

    public TimelineTests(MigratedDatabase database)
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
    public async Task List_SeveralPostsOfOneDay_LastPostedFirst()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var day = new DateOnly(2025, 2, 10);
        var newer = await AddPostAsync(author, new DateOnly(2025, 2, 11));
        var first = await AddPostAsync(author, day);
        var second = await AddPostAsync(author, day);
        var third = await AddPostAsync(author, day);
        var older = await AddPostAsync(author, new DateOnly(2025, 2, 9));

        var page = await ListAsync(device);

        Assert.Equal([newer, third, second, first, older], GetIds(page));
        Assert.Equal(
            ["2025-02-11", "2025-02-10", "2025-02-10", "2025-02-10", "2025-02-09"],
            GetPosts(page).Select(post => post.GetProperty("date").GetString()));
        Assert.Equal(JsonValueKind.Null, page.GetProperty("next").ValueKind);
    }

    [Fact]
    public async Task List_PostsOfSeveralYears_NewestDateFirstWhateverTheirPostingOrder()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var made = new List<Made>
        {
            await AddMadeAsync(author, new DateOnly(2023, 6, 1)),
            await AddMadeAsync(author, new DateOnly(2029, 12, 31)),
            await AddMadeAsync(author, new DateOnly(2021, 1, 1)),
            await AddMadeAsync(author, new DateOnly(2025, 2, 10)),
            await AddMadeAsync(author, new DateOnly(2024, 12, 31)),
            await AddMadeAsync(author, new DateOnly(2025, 2, 9)),
        };

        var page = await ListAsync(device);

        Assert.Equal(
            ["2029-12-31", "2025-02-10", "2025-02-09", "2024-12-31", "2023-06-01", "2021-01-01"],
            GetPosts(page).Select(post => post.GetProperty("date").GetString()));
        Assert.Equal(Newest(made).Select(post => post.Id), GetIds(page));
    }

    [Fact]
    public async Task List_Post_HasTheSameShapeAsInHome()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var (cousin, _) = await _people.AddAsync();
        var postId = await AddPostAsync(author, new DateOnly(2025, 2, 10), photoCount: 3, caption: "Invented caption");
        await using (var context = _database.CreateContext())
        {
            var now = _clock.GetUtcNow();
            context.Comments.Add(Comment.Create(postId, cousin, Guid.NewGuid(), "Invented comment", now));
            context.Reactions.Add(new Reaction(postId, cousin, ReactionKind.Heart, now));
            await context.SaveChangesAsync(Cancellation);
        }

        var post = Assert.Single(GetPosts(await ListAsync(device)));

        Assert.Equal(postId, post.GetProperty("id").GetGuid());
        Assert.Equal(1, post.GetProperty("commentCount").GetInt32());
        Assert.Equal(3, post.GetProperty("photos").GetArrayLength());
        Assert.True(post.GetProperty("canEdit").GetBoolean());
        Assert.Equal(post.GetRawText(), (await FindAsync(device, postId)).GetRawText());
    }

    [Fact]
    public async Task ListAndMonths_PostWhoseDateChanged_MovesInBoth()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var january = await AddPostAsync(author, new DateOnly(2025, 1, 10));
        var moved = await AddPostAsync(author, new DateOnly(2025, 2, 10));
        var december = await AddPostAsync(author, new DateOnly(2024, 12, 5));
        Assert.Equal([moved, january, december], GetIds(await ListAsync(device)));
        Assert.Equal(["2025-02", "2025-01", "2024-12"], await GetMonthsAsync(device));

        using (var response = await device.SendAsync(
            HttpMethod.Patch, $"/api/posts/{moved}", JsonContent.Create(new { caption = " ", date = "2024-11-20" })))
        {
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        }

        var page = await ListAsync(device);
        Assert.Equal([january, december, moved], GetIds(page));
        Assert.Equal("2024-11-20", GetPosts(page)[2].GetProperty("date").GetString());
        Assert.Equal(["2025-01", "2024-12", "2024-11"], await GetMonthsAsync(device));
    }

    [Theory]
    [InlineData("2024-03", new[] { "2024-03-01", "2024-02-29", "2024-01-01", "2023-12-31" })]
    [InlineData("2024-02", new[] { "2024-02-29", "2024-01-01", "2023-12-31" })]
    [InlineData("2024-01", new[] { "2024-01-01", "2023-12-31" })]
    [InlineData("2023-12", new[] { "2023-12-31" })]
    [InlineData("2023-11", new string[0])]
    [InlineData("2024-04", new[] { "2024-03-01", "2024-02-29", "2024-01-01", "2023-12-31" })]
    [InlineData("9999-12", new[] { "2024-03-01", "2024-02-29", "2024-01-01", "2023-12-31" })]
    [InlineData("0001-01", new string[0])]
    public async Task List_StartingAtAMonth_BeginsWithItsLastDayAndGoesToOlderMonths(string month, string[] dates)
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        foreach (var date in new[] { "2023-12-31", "2024-03-01", "2024-01-01", "2024-02-29" })
        {
            await AddPostAsync(author, DateOnly.Parse(date, CultureInfo.InvariantCulture));
        }

        var page = await ListAsync(device, month);

        Assert.Equal(dates, GetPosts(page).Select(post => post.GetProperty("date").GetString()));
        Assert.Equal(JsonValueKind.Null, page.GetProperty("next").ValueKind);
    }

    [Fact]
    public async Task List_StartingAtAMonthWithoutPhotos_BeginsWithTheNextOlderPost()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        await AddPostAsync(author, new DateOnly(2025, 3, 31));
        var january = await AddPostAsync(author, new DateOnly(2025, 1, 31));
        var older = await AddPostAsync(author, new DateOnly(2024, 6, 1));

        Assert.Equal([january, older], GetIds(await ListAsync(device, "2025-02")));
        Assert.Equal([older], GetIds(await ListAsync(device, "2024-12")));
    }

    [Fact]
    public async Task List_StartingAtAMonthOlderThanEveryPost_IsEmpty()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        await AddPostAsync(author, new DateOnly(2025, 3, 31));

        var page = await ListAsync(device, "2020-01");

        Assert.Empty(GetPosts(page));
        Assert.Equal(JsonValueKind.Null, page.GetProperty("next").ValueKind);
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
            await AddPostAsync(author, new DateOnly(2025, 2, 10));
        }

        var page = await ListAsync(device);

        Assert.Equal(count, GetPosts(page).Length);
        Assert.Equal(JsonValueKind.Null, page.GetProperty("next").ValueKind);
    }

    [Fact]
    public async Task List_ManyPosts_ComesInPartsOfTwentyThatMayEndInTheMiddleOfADay()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var expected = Newest(await AddThreePostsPerDayAsync(author, days: 15, lastDay: new DateOnly(2025, 3, 1)));

        var first = await ListAsync(device);
        var second = await ListAsync(device, after: GetNext(first));
        var third = await ListAsync(device, after: GetNext(second));

        // 20 posts end after the second post of the seventh day, and 40 after the first of the fourteenth
        Assert.Equal(expected[..20].Select(post => post.Id), GetIds(first));
        Assert.Equal(expected[20..40].Select(post => post.Id), GetIds(second));
        Assert.Equal(expected[40..].Select(post => post.Id), GetIds(third));
        Assert.Equal(JsonValueKind.Null, third.GetProperty("next").ValueKind);
        Assert.Equal(expected[19].Date, expected[20].Date);
        Assert.Equal(expected[39].Date, expected[40].Date);
    }

    [Fact]
    public async Task List_NextAfterTwentyOnePosts_ContinuesWithTheLastOne()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var expected = Newest(await AddThreePostsPerDayAsync(author, days: 7, lastDay: new DateOnly(2025, 3, 1)));

        var first = await ListAsync(device);
        var second = await ListAsync(device, after: GetNext(first));

        Assert.Equal(expected[..20].Select(post => post.Id), GetIds(first));
        Assert.Equal([expected[20].Id], GetIds(second));
        Assert.Equal(JsonValueKind.Null, second.GetProperty("next").ValueKind);
    }

    [Fact]
    public async Task List_MonthAndAfterTogether_BothApply()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;

        // 45 posts from 1 March back to 15 February
        var expected = Newest(await AddThreePostsPerDayAsync(author, days: 15, lastDay: new DateOnly(2025, 3, 1)));
        var inFebruary = expected.Where(post => post.Date.Month == 2).ToList();

        var first = await ListAsync(device, "2025-02");
        var second = await ListAsync(device, "2025-02", GetNext(first));
        var third = await ListAsync(device, "2025-02", GetNext(second));

        Assert.Equal(inFebruary[..20].Select(post => post.Id), GetIds(first));
        Assert.Equal(inFebruary[20..40].Select(post => post.Id), GetIds(second));
        Assert.Equal(inFebruary[40..].Select(post => post.Id), GetIds(third));
        Assert.Equal(JsonValueKind.Null, third.GetProperty("next").ValueKind);

        // The month is the limit when the cursor is newer, and the cursor when the month is newer
        var cursorInMarch = new TestCursor(expected[1]).ToString();
        var startedByMonth = await ListAsync(device, "2025-02", cursorInMarch);
        Assert.Equal(inFebruary[..20].Select(post => post.Id), GetIds(startedByMonth));
        var cursorInFebruary = new TestCursor(inFebruary[5]).ToString();
        Assert.Equal(
            inFebruary[6..26].Select(post => post.Id),
            GetIds(await ListAsync(device, "2025-03", cursorInFebruary)));
    }

    [Fact]
    public async Task List_PostsMadeAndDeletedBetweenParts_NoneIsRepeatedOrMissing()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var made = Newest(await AddThreePostsPerDayAsync(author, days: 10, lastDay: new DateOnly(2025, 3, 1)));
        var posts = new TestPosts(_database, _clock);

        var first = await ListAsync(device);

        // The last post shown, where the next part starts, and one that was not shown yet, and one that was
        await posts.DeleteAsync(made[19].Id);
        await posts.DeleteAsync(made[24].Id);
        await posts.DeleteAsync(made[3].Id);

        // A post of the newest day, which part one did not hold, and one of the oldest
        var newest = await AddPostAsync(author, new DateOnly(2025, 3, 2));
        var oldest = await AddPostAsync(author, new DateOnly(2024, 1, 1));
        var second = await ListAsync(device, after: GetNext(first));

        Assert.Equal(made[..20].Select(post => post.Id), GetIds(first));
        var expected = made[20..].Select(post => post.Id).Where(id => id != made[24].Id).Append(oldest).ToList();
        Assert.Equal(expected, GetIds(second));
        Assert.DoesNotContain(newest, GetIds(second));
        Assert.Equal(JsonValueKind.Null, second.GetProperty("next").ValueKind);
    }

    [Theory]
    [InlineData("2025-2")]
    [InlineData("2025-13")]
    [InlineData("2025-00")]
    [InlineData("202502")]
    [InlineData("2025-02-01")]
    [InlineData("25-02")]
    [InlineData("0000-01")]
    [InlineData(" 2025-02")]
    [InlineData("2025-02 ")]
    [InlineData("-2025-02")]
    [InlineData("+025-02")]
    [InlineData("2025_02")]
    [InlineData("２０２５-02")]
    [InlineData("February")]
    public async Task List_MonthThatIsNotYearAndMonth_IsRefused(string month)
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        await AddPostAsync(author, new DateOnly(2025, 2, 10));
        await AssertRouteAnswersAsync(device, PATH);

        using var response = await device.SendAsync(HttpMethod.Get, $"{PATH}?month={Uri.EscapeDataString(month)}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData("nonsense")]
    [InlineData("2025-02-10")]
    [InlineData("2025-02-10_")]
    [InlineData("2025-02-10_not-an-id")]
    [InlineData("2025-02-30_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("2025-2-10_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("20250210_0193f2a1-7c00-7abc-8def-0123456789ab")]
    [InlineData("2025-02-10_0193f2a17c007abc8def0123456789ab")]
    [InlineData("2025-02-10_0193f2a1-7c00-7abc-8def-0123456789ab_1")]
    [InlineData("1893481200000000_0193f2a1-7c00-7abc-8def-0123456789ab")]
    public async Task List_AfterSomethingElse_IsRefused(string after)
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        await AddPostAsync(author, new DateOnly(2025, 2, 10));
        await AssertRouteAnswersAsync(device, PATH);

        using var response = await device.SendAsync(HttpMethod.Get, $"{PATH}?after={Uri.EscapeDataString(after)}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task List_BadMonthWithAGoodAfter_IsRefused()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var post = await AddMadeAsync(author, new DateOnly(2025, 2, 10));
        await AssertRouteAnswersAsync(device, $"{PATH}?month=2025-03&after={new TestCursor(post)}");

        using var response = await device.SendAsync(
            HttpMethod.Get, $"{PATH}?month=2025-3&after={new TestCursor(post)}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task ListAndMonths_PostWithoutPhotos_IsInNeitherRoute()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var kept = await AddPostAsync(author, new DateOnly(2025, 1, 10));
        var emptied = await AddPostAsync(author, new DateOnly(2025, 2, 10), photoCount: 2);
        var photoIds = await GetPhotoIdsAsync(emptied);
        await using (var context = _database.CreateContext())
        {
            Assert.Equal(2, await context.Photos.Where(photo => photoIds.Contains(photo.Id))
                .ExecuteDeleteAsync(Cancellation));
        }

        Assert.Equal([kept], GetIds(await ListAsync(device)));
        Assert.Equal([kept], GetIds(await ListAsync(device, "2025-02")));
        Assert.Equal(["2025-01"], await GetMonthsAsync(device));
    }

    [Fact]
    public async Task List_TwentyPosts_TakesAsManyQueriesAsOne()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var (cousin, _) = await _people.AddAsync();
        await AddPostAsync(author, new DateOnly(2025, 2, 10));
        var forOne = await CountQueriesAsync(device, expectedPosts: 1);

        for (var number = 0; number < 19; number++)
        {
            var postId = await AddPostAsync(
                number % 2 == 0 ? author : cousin, new DateOnly(2025, 2, 1 + number), photoCount: 3);
            await using var context = _database.CreateContext();
            var now = _clock.GetUtcNow();
            context.Comments.Add(Comment.Create(postId, author, Guid.NewGuid(), "Invented comment", now));
            context.Reactions.Add(new Reaction(postId, cousin, ReactionKind.Wow, now));
            await context.SaveChangesAsync(Cancellation);
        }

        var forTwenty = await CountQueriesAsync(device, expectedPosts: PAGE_SIZE);

        // At least the posts, their photos and their reactions: a count of nothing would prove nothing
        Assert.InRange(forOne, 3, 10);
        Assert.Equal(forOne, forTwenty);
    }

    [Fact]
    public async Task Months_PostsOfSeveralYears_NewestFirstEachOnce()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        foreach (var date in new[]
        {
            "2023-12-31", "2025-02-01", "2025-03-15", "2025-02-28", "2025-02-10", "2024-01-01", "2023-12-01",
            "2025-03-02",
        })
        {
            await AddPostAsync(author, DateOnly.Parse(date, CultureInfo.InvariantCulture));
        }

        var months = await GetMonthsAsync(device);

        Assert.Equal(["2025-03", "2025-02", "2024-01", "2023-12"], months);
    }

    [Fact]
    public async Task Months_NoPosts_IsAnEmptyList()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;

        using var response = await device.SendAsync(HttpMethod.Get, MONTHS_PATH);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await _uploads.ReadAsync(response);
        Assert.Equal(0, body.GetProperty("months").GetArrayLength());
    }

    [Fact]
    public async Task Months_ReadsThemInTheDatabase_WithAsManyQueriesForManyPostsAsForOne()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        await AddPostAsync(author, new DateOnly(2025, 2, 10));
        var forOne = await CountMonthQueriesAsync(device, expectedMonths: 1);

        for (var number = 0; number < 29; number++)
        {
            await AddPostAsync(author, new DateOnly(2025, 2, 1).AddDays(number % 20), photoCount: 2);
            await AddPostAsync(author, new DateOnly(2024, 1 + (number % 12), 1));
        }

        var forMany = await CountMonthQueriesAsync(device, expectedMonths: 13);

        Assert.InRange(forOne, 1, 3);
        Assert.Equal(forOne, forMany);
    }

    private async Task<Guid> AddPostAsync(
        Guid authorId, DateOnly date, int photoCount = 1, string? caption = null)
    {
        return (await AddMadeAsync(authorId, date, photoCount, caption)).Id;
    }

    private async Task<Made> AddMadeAsync(
        Guid authorId, DateOnly date, int photoCount = 1, string? caption = null)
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

        // A new minute, so that the IDs of version 7 grow with the order of posting
        _clock.Advance(TimeSpan.FromMinutes(1));
        return new Made(post.Id, date);
    }

    /// <returns>Three posts for each of the days that end with <paramref name="lastDay"/>.</returns>
    private async Task<List<Made>> AddThreePostsPerDayAsync(Guid authorId, int days, DateOnly lastDay)
    {
        var made = new List<Made>();
        for (var day = 0; day < days; day++)
        {
            for (var number = 0; number < 3; number++)
            {
                made.Add(await AddMadeAsync(authorId, lastDay.AddDays(-day)));
            }
        }

        return made;
    }

    /// <summary>
    /// Orders posts as PostgreSQL does: by date, then by ID as its bytes are compared, which the text of an ID of
    /// version 7 follows.
    /// </summary>
    private static List<Made> Newest(IEnumerable<Made> made)
    {
        return made
            .OrderByDescending(post => post.Date)
            .ThenByDescending(post => post.Id.ToString("D"), StringComparer.Ordinal)
            .ToList();
    }

    private async Task<List<Guid>> GetPhotoIdsAsync(Guid postId)
    {
        await using var context = _database.CreateContext();
        return await context.PostPhotos.Where(link => link.PostId == postId)
            .OrderBy(link => link.Position).Select(link => link.PhotoId).ToListAsync(Cancellation);
    }

    private async Task<JsonElement> ListAsync(Device device, string? month = null, string? after = null)
    {
        var query = new List<string>();
        if (month is not null)
        {
            query.Add($"month={Uri.EscapeDataString(month)}");
        }

        if (after is not null)
        {
            query.Add($"after={Uri.EscapeDataString(after)}");
        }

        var path = query.Count == 0 ? PATH : $"{PATH}?{string.Join('&', query)}";
        using var response = await device.SendAsync(HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await _uploads.ReadAsync(response);
    }

    /// <summary>
    /// Makes sure that a refusal comes from the value, and not from a route that is missing.
    /// </summary>
    private static async Task AssertRouteAnswersAsync(Device device, string path)
    {
        using var response = await device.SendAsync(HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private async Task<JsonElement> FindAsync(Device device, Guid id)
    {
        using var response = await device.SendAsync(HttpMethod.Get, $"/api/posts/{id}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await _uploads.ReadAsync(response);
    }

    private async Task<string[]> GetMonthsAsync(Device device)
    {
        using var response = await device.SendAsync(HttpMethod.Get, MONTHS_PATH);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await _uploads.ReadAsync(response);
        return body.GetProperty("months").EnumerateArray().Select(month => month.GetString()!).ToArray();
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

    private async Task<int> CountMonthQueriesAsync(Device device, int expectedMonths)
    {
        await GetMonthsAsync(device);
        _queries.Reset();

        var months = await GetMonthsAsync(device);

        var count = _queries.Count;
        Assert.Equal(expectedMonths, months.Length);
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

    private sealed record Made(Guid Id, DateOnly Date);

    /// <summary>
    /// A cursor written by hand, as a page would send it back: the date, an underscore and the ID.
    /// </summary>
    private sealed record TestCursor(Made Target)
    {
        public override string ToString()
        {
            return string.Create(CultureInfo.InvariantCulture, $"{Target.Date:yyyy-MM-dd}_{Target.Id:D}");
        }
    }
}
