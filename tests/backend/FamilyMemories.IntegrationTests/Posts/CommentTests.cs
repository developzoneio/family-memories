using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using FamilyMemories.IntegrationTests.Photos;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Posts;

/// <summary>
/// Writing, reading and deleting comments (SPEC-007 AT-712, AT-713, AT-717, AT-722, AT-723; plan §5).
/// </summary>
public sealed class CommentTests : IClassFixture<MigratedDatabase>, IDisposable
{
    private const string TEXT = "Invented comment: đẹp quá 🎉";
    private const int SAME_MOMENT = 6;

    // Distinctive, so that they are easy to find in a log
    private const string LOGGED_TEXT = "Invented-Comment-4T7";
    private const string LOGGED_NAME = "Invented-Uncle-6M1";

    private readonly MigratedDatabase _database;
    private readonly TestClock _clock = new();
    private readonly ApiFactory _factory;
    private readonly People _people;
    private readonly Uploads _uploads;
    private readonly TestPosts _posts;

    public CommentTests(MigratedDatabase database)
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
    public async Task Write_OnThePostsOfOthers_IsShownToEveryoneOldestFirst()
    {
        using var admin = await SignInAdminAsync();
        var (author, authorDevice) = await _uploads.EnterAsync();
        using var _ = authorDevice;
        var (_, other) = await _uploads.EnterAsync();
        using var __ = other;
        await RenameAsync(author, "Invented Aunt");
        var postId = await _posts.AddByAsync(author);
        Assert.Empty(await ListAsync(other, postId));

        var start = _clock.GetUtcNow();
        var ids = new List<Guid>();
        foreach (var (device, name, text) in new[]
        {
            (other, "Tester", "first"),
            (authorDevice, "Invented Aunt", "second"),
            (admin, AdminAccount.USERNAME, "third"),
        })
        {
            var comment = await WriteAsync(device, postId, $"  {text}\r\n");
            Assert.Equal(name, comment.GetProperty("author").GetString());
            Assert.Equal(text, comment.GetProperty("text").GetString());
            Assert.Equal(_clock.GetUtcNow(), comment.GetProperty("createdAt").GetDateTimeOffset());
            Assert.True(comment.GetProperty("canDelete").GetBoolean());
            ids.Add(comment.GetProperty("id").GetGuid());
            _clock.Advance(TimeSpan.FromMinutes(1));
        }

        foreach (var (device, canDelete) in new (Device, bool[])[]
        {
            (other, [true, false, false]),
            (authorDevice, [false, true, false]),
            (admin, [true, true, true]),
        })
        {
            var comments = await ListAsync(device, postId);
            Assert.Equal(ids, GetIds(comments));
            Assert.Equal(["first", "second", "third"], GetTexts(comments));
            Assert.Equal(
                ["Tester", "Invented Aunt", AdminAccount.USERNAME],
                comments.Select(comment => comment.GetProperty("author").GetString()));
            Assert.Equal(start, comments[0].GetProperty("createdAt").GetDateTimeOffset());
            Assert.Equal(canDelete, comments.Select(comment => comment.GetProperty("canDelete").GetBoolean()));
            Assert.Equal(3, await CountInPostAsync(device, postId));
        }
    }

    [Fact]
    public async Task List_CommentsOfTheSameMoment_AlwaysComeInOneOrder()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await _posts.AddByAsync(author);
        var ids = new List<Guid>();
        for (var number = 0; number < 5; number++)
        {
            ids.Add((await WriteAsync(device, postId, TEXT)).GetProperty("id").GetGuid());
        }

        Assert.Equal(ids.Order(), GetIds(await ListAsync(device, postId)));
    }

    [Theory]
    [InlineData("<b>not bold</b><script>alert(1)</script>")]
    [InlineData("{{name}} & \"quoted\" 'text' \\ %s")]
    [InlineData("\u202Eright to left\u202C and עברית")]
    [InlineData("one\n\ntwo")]
    public async Task Write_TextWithCode_ComesBackAsTyped(string text)
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await _posts.AddByAsync(author);

        Assert.Equal(text, (await WriteAsync(device, postId, text)).GetProperty("text").GetString());

        Assert.Equal([text], GetTexts(await ListAsync(device, postId)));
    }

    [Fact]
    public async Task Write_AgainstARule_IsRefusedAndAtItsLimitAccepted()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await _posts.AddByAsync(author);
        var requestId = Guid.NewGuid();

        foreach (var (body, code) in new (object Body, string Code)[]
        {
            (new { requestId }, "comment_empty"),
            (new { requestId, text = "" }, "comment_empty"),
            (new { requestId, text = " \r\n\0 " }, "comment_empty"),
            (new { requestId, text = new string('ế', 1_001) }, "comment_too_long"),
        })
        {
            using var response = await SendAsync(device, postId, body);
            await _uploads.AssertRefusedAsync(response, HttpStatusCode.BadRequest, code);
        }

        using (var withoutRequestId = await SendAsync(device, postId, new { text = TEXT }))
        {
            Assert.Equal(HttpStatusCode.BadRequest, withoutRequestId.StatusCode);
        }

        Assert.Empty(await ListAsync(device, postId));
        var longest = new string('ế', 1_000);
        Assert.Equal(longest, (await WriteAsync(device, postId, longest)).GetProperty("text").GetString());
    }

    [Fact]
    public async Task WriteAndList_UnknownPostOrPostWithoutPhotos_IsNotFound()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var emptied = await _posts.AddByAsync(author);
        await WriteAsync(device, emptied, TEXT);
        await _posts.EmptyAsync(emptied);

        foreach (var postId in new[] { Guid.NewGuid(), emptied })
        {
            using var written = await SendAsync(device, postId, new { requestId = Guid.NewGuid(), text = TEXT });
            await _uploads.AssertRefusedAsync(written, HttpStatusCode.NotFound, "post_not_found");
            using var listed = await device.SendAsync(HttpMethod.Get, GetPath(postId));
            await _uploads.AssertRefusedAsync(listed, HttpStatusCode.NotFound, "post_not_found");
        }
    }

    [Fact]
    public async Task Write_SameRequestAgain_AnswersWithTheFirstComment()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var (_, other) = await _uploads.EnterAsync();
        using var __ = other;
        var postId = await _posts.AddByAsync(author);
        var requestId = Guid.NewGuid();
        var first = await WriteAsync(device, postId, TEXT, requestId);

        _clock.Advance(TimeSpan.FromMinutes(1));
        var second = await WriteAsync(device, postId, $" {TEXT} ", requestId);

        Assert.Equal(first.GetRawText(), second.GetRawText());
        Assert.Single(await ListAsync(device, postId));

        // The ID of one person means nothing for another, and the same text may be written twice on purpose
        await WriteAsync(other, postId, TEXT, requestId);
        await WriteAsync(device, postId, TEXT);
        Assert.Equal(3, (await ListAsync(device, postId)).Length);
    }

    [Fact]
    public async Task Write_SameRequestWithOtherContent_IsRefused()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await _posts.AddByAsync(author);
        var otherPostId = await _posts.AddByAsync(author);
        var requestId = Guid.NewGuid();
        await WriteAsync(device, postId, TEXT, requestId);

        using (var response = await SendAsync(device, postId, new { requestId, text = "Another invented comment" }))
        {
            await _uploads.AssertRefusedAsync(response, HttpStatusCode.Conflict, "request_reused");
        }

        using (var response = await SendAsync(device, otherPostId, new { requestId, text = TEXT }))
        {
            await _uploads.AssertRefusedAsync(response, HttpStatusCode.Conflict, "request_reused");
        }

        Assert.Equal([TEXT], GetTexts(await ListAsync(device, postId)));
        Assert.Empty(await ListAsync(device, otherPostId));
    }

    [Fact]
    public async Task Write_SameRequestAtTheSameMoment_MakesOneComment()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await _posts.AddByAsync(author);
        var requestId = Guid.NewGuid();

        var comments = await Task.WhenAll(
            Enumerable.Range(0, SAME_MOMENT).Select(_ => WriteAsync(device, postId, TEXT, requestId)));

        Assert.Single(comments.Select(comment => comment.GetRawText()).Distinct());
        Assert.Single(await ListAsync(device, postId));
    }

    [Fact]
    public async Task Write_OnAPostThatIsBeingDeleted_WaitsAndSavesNothing()
    {
        var (author, _) = await _people.AddAsync();
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await _posts.AddByAsync(author);
        await using var blocker = _database.CreateContext();
        await using var transaction = await blocker.Database.BeginTransactionAsync(Cancellation);
        await blocker.Posts.Where(post => post.Id == postId).ExecuteDeleteAsync(Cancellation);

        var writing = SendAsync(device, postId, new { requestId = Guid.NewGuid(), text = TEXT });
        await WaitForLocksAsync(1, "the comment waits for the deletion");
        await transaction.CommitAsync(Cancellation);

        using var response = await writing;
        await _uploads.AssertRefusedAsync(response, HttpStatusCode.NotFound, "post_not_found");
        Assert.Equal(0, await CountCommentsAsync(postId));
    }

    [Fact]
    public async Task Write_ByTheAuthorWhileTheAdminDeletesThePost_BlocksNeither()
    {
        using var admin = await SignInAdminAsync();
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await _posts.AddByAsync(author);

        // Holds the comment between its two locks, until the deletion has asked for both of its own
        await using var blocker = _database.CreateContext();
        await using var transaction = await blocker.Database.BeginTransactionAsync(Cancellation);
        await blocker.Database.ExecuteSqlAsync(
            $"SELECT FROM members WHERE id = {author} FOR NO KEY UPDATE", Cancellation);
        var writing = SendAsync(device, postId, new { requestId = Guid.NewGuid(), text = TEXT });
        await WaitForLocksAsync(1, "the comment waits");
        var deleting = admin.SendAsync(HttpMethod.Delete, $"/api/posts/{postId}");
        await WaitForLocksAsync(2, "the deletion waits too");
        await transaction.CommitAsync(Cancellation);

        using var deleted = await deleting;
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);

        // Saved first and deleted with the post. Its answer is read afterwards, so it may already be gone
        using var written = await writing;
        Assert.Contains(written.StatusCode, new[] { HttpStatusCode.Created, HttpStatusCode.NotFound });
        Assert.Equal(0, await CountCommentsAsync(postId));
    }

    [Fact]
    public async Task Delete_ByTheWriterAndTheAdmin_IsGoneForEveryone()
    {
        using var admin = await SignInAdminAsync();
        var (author, authorDevice) = await _uploads.EnterAsync();
        using var _ = authorDevice;
        var (_, writer) = await _uploads.EnterAsync();
        using var __ = writer;
        var postId = await _posts.AddByAsync(author);
        await WriteAsync(authorDevice, postId, "kept");

        foreach (var deleter in new[] { writer, admin })
        {
            var id = (await WriteAsync(writer, postId, TEXT)).GetProperty("id").GetGuid();

            using (var deleted = await DeleteAsync(deleter, id))
            {
                Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
            }

            Assert.Equal(["kept"], GetTexts(await ListAsync(authorDevice, postId)));
            Assert.Equal(1, await CountInPostAsync(authorDevice, postId));
            using var again = await DeleteAsync(deleter, id);
            await _uploads.AssertRefusedAsync(again, HttpStatusCode.NotFound, "comment_not_found");
        }
    }

    [Fact]
    public async Task Delete_ByThePostsAuthorOrAnotherMember_IsRefusedAndDeletesNothing()
    {
        var (author, authorDevice) = await _uploads.EnterAsync();
        using var _ = authorDevice;
        var (_, writer) = await _uploads.EnterAsync();
        using var __ = writer;
        var (_, other) = await _uploads.EnterAsync();
        using var ___ = other;
        var postId = await _posts.AddByAsync(author);
        var id = (await WriteAsync(writer, postId, TEXT)).GetProperty("id").GetGuid();

        foreach (var device in new[] { authorDevice, other })
        {
            using var response = await DeleteAsync(device, id);

            Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
            Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        }

        Assert.Equal([id], GetIds(await ListAsync(writer, postId)));
    }

    [Fact]
    public async Task Revoke_AWriter_KeepsTheirCommentsAndRefusesTheirRequests()
    {
        using var admin = await SignInAdminAsync();
        var (author, authorDevice) = await _uploads.EnterAsync();
        using var _ = authorDevice;
        var (writer, writerDevice) = await _uploads.EnterAsync();
        using var __ = writerDevice;
        var postId = await _posts.AddByAsync(author);
        var id = (await WriteAsync(writerDevice, postId, TEXT)).GetProperty("id").GetGuid();
        await RenameAsync(writer, "Invented Cousin");

        await _people.RevokeAsync(writer);

        foreach (var response in new[]
        {
            await SendAsync(writerDevice, postId, new { requestId = Guid.NewGuid(), text = TEXT }),
            await writerDevice.SendAsync(HttpMethod.Get, GetPath(postId)),
            await DeleteAsync(writerDevice, id),
        })
        {
            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
            response.Dispose();
        }

        var comment = Assert.Single(await ListAsync(authorDevice, postId));
        Assert.Equal(TEXT, comment.GetProperty("text").GetString());
        Assert.Equal("Invented Cousin", comment.GetProperty("author").GetString());
        using var deleted = await DeleteAsync(admin, id);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
    }

    [Fact]
    public async Task Log_OfWritingAndRefusingComments_HoldsNoTextAndNoName()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var (_, other) = await _uploads.EnterAsync();
        using var __ = other;
        await RenameAsync(author, LOGGED_NAME);
        var postId = await _posts.AddByAsync(author);
        var requestId = Guid.NewGuid();
        var comment = await WriteAsync(device, postId, LOGGED_TEXT, requestId);
        Assert.Equal(LOGGED_NAME, comment.GetProperty("author").GetString());
        var id = comment.GetProperty("id").GetGuid();
        Assert.Single(await ListAsync(other, postId));

        var tooLong = string.Concat(Enumerable.Repeat(LOGGED_TEXT, 100));
        foreach (var (body, status) in new (object Body, HttpStatusCode Status)[]
        {
            (new { requestId, text = LOGGED_TEXT }, HttpStatusCode.Created),
            (new { requestId, text = $"{LOGGED_TEXT}!" }, HttpStatusCode.Conflict),
            (new { requestId, text = tooLong }, HttpStatusCode.BadRequest),
            (new { requestId, text = new[] { LOGGED_TEXT } }, HttpStatusCode.BadRequest),
            (new { requestId = LOGGED_TEXT, text = LOGGED_TEXT }, HttpStatusCode.BadRequest),
        })
        {
            using var response = await SendAsync(device, postId, body);
            Assert.Equal(status, response.StatusCode);
        }

        using (var refused = await DeleteAsync(other, id))
        {
            Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
        }

        using (var deleted = await DeleteAsync(device, id))
        {
            Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        }

        Assert.NotEmpty(_factory.Logs.Entries);
        foreach (var entry in _factory.Logs.Entries)
        {
            foreach (var text in new[] { LOGGED_TEXT, LOGGED_NAME })
            {
                Assert.DoesNotContain(text, $"{entry.Message} {entry.Exception}", StringComparison.Ordinal);
            }
        }
    }

    private static string GetPath(Guid postId)
    {
        return $"/api/posts/{postId}/comments";
    }

    private async Task<Device> SignInAdminAsync()
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        return await account.SignInAsync();
    }

    private Task<HttpResponseMessage> SendAsync(Device device, Guid postId, object body)
    {
        return device.SendAsync(HttpMethod.Post, GetPath(postId), JsonContent.Create(body));
    }

    private async Task<JsonElement> WriteAsync(Device device, Guid postId, string text, Guid? requestId = null)
    {
        using var response = await SendAsync(
            device, postId, new { requestId = requestId ?? Guid.NewGuid(), text });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return await _uploads.ReadAsync(response);
    }

    private async Task<JsonElement[]> ListAsync(Device device, Guid postId)
    {
        using var response = await device.SendAsync(HttpMethod.Get, GetPath(postId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await _uploads.ReadAsync(response)).GetProperty("comments").EnumerateArray().ToArray();
    }

    private Task<HttpResponseMessage> DeleteAsync(Device device, Guid id)
    {
        return device.SendAsync(HttpMethod.Delete, $"/api/comments/{id}");
    }

    /// <returns>The number of comments that the post itself shows.</returns>
    private async Task<int> CountInPostAsync(Device device, Guid postId)
    {
        using var response = await device.SendAsync(HttpMethod.Get, $"/api/posts/{postId}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await _uploads.ReadAsync(response)).GetProperty("commentCount").GetInt32();
    }

    private async Task<int> CountCommentsAsync(Guid postId)
    {
        await using var context = _database.CreateContext();
        return await context.Comments.CountAsync(comment => comment.PostId == postId, Cancellation);
    }

    private static IEnumerable<Guid> GetIds(JsonElement[] comments)
    {
        return comments.Select(comment => comment.GetProperty("id").GetGuid());
    }

    private static IEnumerable<string?> GetTexts(JsonElement[] comments)
    {
        return comments.Select(comment => comment.GetProperty("text").GetString());
    }

    private Task WaitForLocksAsync(int count, string what)
    {
        return _uploads.WaitUntilAsync(async () => await _database.CountWaitingForALockAsync() == count, what);
    }

    private async Task RenameAsync(Guid memberId, string name)
    {
        await using var context = _database.CreateContext();
        Assert.Equal(1, await context.Database.ExecuteSqlAsync(
            $"UPDATE members SET name = {name} WHERE id = {memberId}", Cancellation));
    }
}
