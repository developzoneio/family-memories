using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using FamilyMemories.IntegrationTests.Photos;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Posts;

/// <summary>
/// Making a post (SPEC-007 AT-701, AT-702, AT-704, AT-710, AT-722, AT-723; plan §5).
/// </summary>
public sealed class MakePostTests : IClassFixture<MigratedDatabase>, IDisposable
{
    private const string PATH = "/api/posts";
    private const string CAPTION = "Invented caption: Tết ở Đà Lạt 🎉";
    private const int SAME_MOMENT = 6;

    // Distinctive, so that they are easy to find in a log
    private const string LOGGED_CAPTION = "Invented-Caption-8V3";
    private const string LOGGED_NAME = "Invented-Aunt-5K9";

    // In Vietnam, where the clock of these tests starts at 07:00
    private static readonly DateOnly _today = new(2030, 1, 1);

    private readonly MigratedDatabase _database;
    private readonly TestClock _clock = new();
    private readonly ApiFactory _factory;
    private readonly Uploads _uploads;

    public MakePostTests(MigratedDatabase database)
    {
        _database = database;
        _factory = new ApiFactory(database.ConnectionString)
        {
            Clock = _clock,
            PasswordHasher = new FakePasswordHasher(),
        };
        _uploads = new Uploads(_factory, new People(database, _clock));
    }

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public void Dispose()
    {
        _factory.Dispose();
    }

    [Theory]
    [InlineData(1)]
    [InlineData(20)]
    public async Task Make_ByAMemberAndTheAdmin_AnswersWithThePost(int count)
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (_, member) = await _uploads.EnterAsync();
        using var _ = member;
        foreach (var (device, author) in new[] { (member, "Tester"), (admin, AdminAccount.USERNAME) })
        {
            // Not in the order of the uploads, so that the order chosen is the only one that fits
            var photoIds = await StoreAsync(device, count);
            photoIds.Reverse();

            var post = await MakeAsync(
                device, new { requestId = Guid.NewGuid(), photoIds, caption = $" {CAPTION} ", date = "2025-02-10" });

            Assert.Equal(author, post.GetProperty("author").GetString());
            Assert.Equal(_clock.GetUtcNow(), post.GetProperty("createdAt").GetDateTimeOffset());
            Assert.Equal("2025-02-10", post.GetProperty("date").GetString());
            Assert.Equal(CAPTION, post.GetProperty("caption").GetString());
            Assert.False(post.GetProperty("isEdited").GetBoolean());
            Assert.Equal(photoIds, GetPhotoIds(post));
            Assert.Equal(0, post.GetProperty("commentCount").GetInt32());
            Assert.Empty(post.GetProperty("reactions").EnumerateObject());
            Assert.Equal(JsonValueKind.Null, post.GetProperty("myReaction").ValueKind);
            Assert.True(post.GetProperty("canEdit").GetBoolean());
            Assert.True(post.GetProperty("canDelete").GetBoolean());
            await using var context = _database.CreateContext();
            Assert.Equal(
                photoIds,
                await context.PostPhotos.Where(link => link.PostId == post.GetProperty("id").GetGuid())
                    .OrderBy(link => link.Position).Select(link => link.PhotoId).ToListAsync(Cancellation));
        }
    }

    [Fact]
    public async Task Make_WithPhotosReadyAndStillInWork_SaysWhich()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var photoIds = await StoreAsync(device, 2);
        await ChangeAsync($"UPDATE photos SET state = 'Ready', width = 48, height = 64 WHERE id = {photoIds[0]}");

        var post = await MakeAsync(device, new { requestId = Guid.NewGuid(), photoIds });

        var photos = post.GetProperty("photos").EnumerateArray().ToList();
        Assert.Equal(["Ready", "Processing"], photos.Select(photo => photo.GetProperty("state").GetString()));
        Assert.Equal(48, photos[0].GetProperty("width").GetInt32());
        Assert.Equal(64, photos[0].GetProperty("height").GetInt32());
        Assert.Equal(JsonValueKind.Null, photos[1].GetProperty("width").ValueKind);
        Assert.Equal(JsonValueKind.Null, post.GetProperty("caption").ValueKind);
    }

    [Fact]
    public async Task Make_WithoutADate_HasTheDayInVietnam()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;

        _clock.Advance(new TimeSpan(hours: 16, minutes: 59, seconds: 0));
        var before = await MakeAsync(
            device, new { requestId = Guid.NewGuid(), photoIds = await StoreAsync(device, 1) });
        _clock.Advance(TimeSpan.FromMinutes(1));
        var after = await MakeAsync(
            device, new { requestId = Guid.NewGuid(), photoIds = await StoreAsync(device, 1) });

        Assert.Equal("2030-01-01", before.GetProperty("date").GetString());
        Assert.Equal("2030-01-02", after.GetProperty("date").GetString());
    }

    [Fact]
    public async Task Make_AgainstARule_IsRefusedAndAtItsLimitAccepted()
    {
        var (id, device) = await _uploads.EnterAsync();
        using var _ = device;
        var photoIds = await StoreAsync(device, 21);
        var requestId = Guid.NewGuid();
        var one = photoIds[..1];

        await AssertInvalidAsync(new { requestId }, "post_photos_invalid");
        await AssertInvalidAsync(new { requestId, photoIds = Array.Empty<Guid>() }, "post_photos_invalid");
        await AssertInvalidAsync(new { requestId, photoIds }, "post_photos_invalid");
        await AssertInvalidAsync(
            new { requestId, photoIds = new[] { one[0], one[0] } }, "post_photos_invalid");
        await AssertInvalidAsync(
            new { requestId, photoIds = one, caption = new string('ế', 2_001) }, "caption_too_long");
        await AssertInvalidAsync(new { requestId, photoIds = one, date = _today.AddDays(1) }, "date_in_future");
        using (var withoutRequestId = await SendAsync(device, new { photoIds = one }))
        {
            Assert.Equal(HttpStatusCode.BadRequest, withoutRequestId.StatusCode);
        }

        Assert.Equal(0, await CountPostsAsync(id));
        var caption = new string('ế', 2_000);
        var post = await MakeAsync(device, new { requestId, photoIds = one, caption, date = _today });
        Assert.Equal(caption, post.GetProperty("caption").GetString());

        async Task AssertInvalidAsync(object body, string code)
        {
            using var response = await SendAsync(device, body);
            await _uploads.AssertRefusedAsync(response, HttpStatusCode.BadRequest, code);
        }
    }

    [Fact]
    public async Task Make_WithAPhotoThatCannotBePosted_SavesNothing()
    {
        var (id, device) = await _uploads.EnterAsync();
        using var _ = device;
        var (_, other) = await _uploads.EnterAsync();
        using var __ = other;
        var good = (await StoreAsync(device, 1))[0];
        var posted = (await StoreAsync(device, 1))[0];
        await MakeAsync(device, new { requestId = Guid.NewGuid(), photoIds = new[] { posted } });
        var failed = (await StoreAsync(device, 1))[0];
        await ChangeAsync($"UPDATE photos SET state = 'Failed' WHERE id = {failed}");
        var foreign = (await StoreAsync(other, 1))[0];

        foreach (var bad in new[] { posted, failed, foreign, Guid.NewGuid() })
        {
            using var response = await SendAsync(
                device, new { requestId = Guid.NewGuid(), photoIds = new[] { good, bad } });

            await _uploads.AssertRefusedAsync(response, HttpStatusCode.Conflict, "photos_unavailable");
        }

        Assert.Equal(1, await CountPostsAsync(id));
        await MakeAsync(device, new { requestId = Guid.NewGuid(), photoIds = new[] { good } });
    }

    [Fact]
    public async Task Make_WithAPhotoThatIsBeingDeleted_WaitsAndSavesNothing()
    {
        var (id, device) = await _uploads.EnterAsync();
        using var _ = device;
        var photoIds = await StoreAsync(device, 2);
        await using var blocker = _database.CreateContext();
        await using var transaction = await blocker.Database.BeginTransactionAsync(Cancellation);
        await blocker.Photos.Where(photo => photo.Id == photoIds[1]).ExecuteDeleteAsync(Cancellation);

        var sending = SendAsync(device, new { requestId = Guid.NewGuid(), photoIds });
        await _uploads.WaitUntilAsync(IsWaitingForALockAsync, "the post waits for the deletion");
        await transaction.CommitAsync(Cancellation);

        using var response = await sending;
        await _uploads.AssertRefusedAsync(response, HttpStatusCode.Conflict, "photos_unavailable");
        Assert.Equal(0, await CountPostsAsync(id));
    }

    [Fact]
    public async Task Make_SameRequestAgain_AnswersWithTheFirstPost()
    {
        var (id, device) = await _uploads.EnterAsync();
        using var _ = device;
        var (otherId, other) = await _uploads.EnterAsync();
        using var __ = other;
        var requestId = Guid.NewGuid();
        var body = new { requestId, photoIds = await StoreAsync(device, 2), caption = CAPTION };
        var first = await MakeAsync(device, body);

        // The next day in Vietnam: without a date, the request still asks for the day of posting
        _clock.Advance(TimeSpan.FromHours(20));
        var second = await MakeAsync(device, body);

        Assert.Equal(first.GetRawText(), second.GetRawText());
        Assert.Equal(1, await CountPostsAsync(id));

        // The ID of one person means nothing for another
        await MakeAsync(other, new { requestId, photoIds = await StoreAsync(other, 1) });
        Assert.Equal(1, await CountPostsAsync(otherId));
    }

    [Fact]
    public async Task Make_SameRequestWithOtherContent_IsRefused()
    {
        var (id, device) = await _uploads.EnterAsync();
        using var _ = device;
        var requestId = Guid.NewGuid();
        var photoIds = await StoreAsync(device, 2);
        var more = await StoreAsync(device, 1);
        Guid[] reversed = [photoIds[1], photoIds[0]];
        await MakeAsync(device, new { requestId, photoIds, caption = CAPTION });

        foreach (var body in new object[]
        {
            new { requestId, photoIds, caption = "Another invented caption" },
            new { requestId, photoIds },
            new { requestId, photoIds, caption = CAPTION, date = _today.AddDays(-1) },
            new { requestId, photoIds = reversed, caption = CAPTION },
            new { requestId, photoIds = more, caption = CAPTION },
        })
        {
            using var response = await SendAsync(device, body);

            await _uploads.AssertRefusedAsync(response, HttpStatusCode.Conflict, "request_reused");
        }

        Assert.Equal(1, await CountPostsAsync(id));
    }

    [Fact]
    public async Task Make_SameRequestAtTheSameMoment_MakesOnePost()
    {
        var (id, device) = await _uploads.EnterAsync();
        using var _ = device;
        var body = new { requestId = Guid.NewGuid(), photoIds = await StoreAsync(device, 3), caption = CAPTION };

        var posts = await Task.WhenAll(Enumerable.Range(0, SAME_MOMENT).Select(_ => MakeAsync(device, body)));

        Assert.Single(posts.Select(post => post.GetRawText()).Distinct());
        Assert.Equal(1, await CountPostsAsync(id));
    }

    [Fact]
    public async Task Make_TwoPostsOfOnePhotoAtTheSameMoment_MakesOne()
    {
        var (id, device) = await _uploads.EnterAsync();
        using var _ = device;
        var photoIds = await StoreAsync(device, 2);
        Guid[] reversed = [photoIds[1], photoIds[0]];

        var responses = await Task.WhenAll(Enumerable.Range(0, SAME_MOMENT).Select(number => SendAsync(
            device,
            new { requestId = Guid.NewGuid(), photoIds = number % 2 == 0 ? photoIds.ToArray() : reversed })));

        Assert.Single(responses, response => response.StatusCode == HttpStatusCode.Created);
        foreach (var response in responses.Where(response => response.StatusCode != HttpStatusCode.Created))
        {
            await _uploads.AssertRefusedAsync(response, HttpStatusCode.Conflict, "photos_unavailable");
        }

        Assert.Equal(1, await CountPostsAsync(id));
        foreach (var response in responses)
        {
            response.Dispose();
        }
    }

    [Fact]
    public async Task Log_OfMakingAndRefusingPosts_HoldsNoCaptionAndNoName()
    {
        var (id, device) = await _uploads.EnterAsync();
        using var _ = device;
        await ChangeAsync($"UPDATE members SET name = {LOGGED_NAME} WHERE id = {id}");
        var requestId = Guid.NewGuid();
        var photoIds = await StoreAsync(device, 1);
        var post = await MakeAsync(device, new { requestId, photoIds, caption = LOGGED_CAPTION });
        Assert.Equal(LOGGED_NAME, post.GetProperty("author").GetString());

        var tooLong = string.Concat(Enumerable.Repeat(LOGGED_CAPTION, 200));
        foreach (var (body, status) in new (object Body, HttpStatusCode Status)[]
        {
            (new { requestId, photoIds, caption = LOGGED_CAPTION }, HttpStatusCode.Created),
            (new { requestId, photoIds, caption = $"{LOGGED_CAPTION}!" }, HttpStatusCode.Conflict),
            (new { requestId = Guid.NewGuid(), photoIds, caption = LOGGED_CAPTION }, HttpStatusCode.Conflict),
            (new { requestId, photoIds, caption = tooLong }, HttpStatusCode.BadRequest),
            (new { requestId, photoIds, caption = new[] { LOGGED_CAPTION } }, HttpStatusCode.BadRequest),
            (new { requestId, photoIds, caption = LOGGED_CAPTION, date = LOGGED_CAPTION }, HttpStatusCode.BadRequest),
        })
        {
            using var response = await SendAsync(device, body);
            Assert.Equal(status, response.StatusCode);
        }

        Assert.NotEmpty(_factory.Logs.Entries);
        foreach (var entry in _factory.Logs.Entries)
        {
            foreach (var text in new[] { LOGGED_CAPTION, LOGGED_NAME })
            {
                Assert.DoesNotContain(text, $"{entry.Message} {entry.Exception}", StringComparison.Ordinal);
            }
        }
    }

    private async Task<List<Guid>> StoreAsync(Device device, int count)
    {
        var photoIds = new List<Guid>();
        for (var number = 0; number < count; number++)
        {
            photoIds.Add(await _uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg()));
        }

        return photoIds;
    }

    private Task<HttpResponseMessage> SendAsync(Device device, object body)
    {
        return device.SendAsync(HttpMethod.Post, PATH, JsonContent.Create(body));
    }

    private async Task<JsonElement> MakeAsync(Device device, object body)
    {
        using var response = await SendAsync(device, body);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return await _uploads.ReadAsync(response);
    }

    private static IEnumerable<Guid> GetPhotoIds(JsonElement post)
    {
        return post.GetProperty("photos").EnumerateArray().Select(photo => photo.GetProperty("id").GetGuid());
    }

    private async Task<int> CountPostsAsync(Guid authorId)
    {
        await using var context = _database.CreateContext();
        return await context.Posts.CountAsync(post => post.AuthorId == authorId, Cancellation);
    }

    private async Task ChangeAsync(FormattableString sql)
    {
        await using var context = _database.CreateContext();
        Assert.Equal(1, await context.Database.ExecuteSqlAsync(sql, Cancellation));
    }

    private async Task<bool> IsWaitingForALockAsync()
    {
        await using var context = _database.CreateContext();
        return await context.Database
            .SqlQuery<bool>($"""
                SELECT EXISTS (
                    SELECT FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'
                ) AS "Value"
                """)
            .SingleAsync(Cancellation);
    }
}
