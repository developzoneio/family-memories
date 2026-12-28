using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FamilyMemories.Domain.Posts;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using FamilyMemories.IntegrationTests.Photos;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Posts;

/// <summary>
/// Choosing, changing and removing a reaction, and who chose what (SPEC-007 AT-714, AT-717, AT-722, AT-723; plan §5).
/// </summary>
public sealed class ReactionTests : IClassFixture<MigratedDatabase>, IDisposable
{
    private const int SAME_MOMENT = 6;

    // Distinctive, so that it is easy to find in a log
    private const string LOGGED_NAME = "Invented-Cousin-2R8";

    private static readonly string[] _kinds = ["heart", "like", "laugh", "wow", "sad"];

    private readonly MigratedDatabase _database;
    private readonly TestClock _clock = new();
    private readonly ApiFactory _factory;
    private readonly People _people;
    private readonly Uploads _uploads;
    private readonly TestPosts _posts;

    public ReactionTests(MigratedDatabase database)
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
    public async Task Choose_EachOfTheFive_ReplacesTheOneBeforeAndCanBeRemoved()
    {
        var (author, _) = await _people.AddAsync();
        var (member, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await _posts.AddByAsync(author);
        var chosenAt = _clock.GetUtcNow();

        foreach (var kind in _kinds)
        {
            var post = await ChooseAsync(device, postId, kind);

            Assert.Equal(postId, post.GetProperty("id").GetGuid());
            Assert.Equal(kind, post.GetProperty("myReaction").GetString());
            Assert.Equal(new Dictionary<string, int> { [kind] = 1 }, GetCounts(post));
            Assert.Equal([("Tester", kind)], await ListAsync(device, postId));
            _clock.Advance(TimeSpan.FromMinutes(1));
        }

        // The time of the first choice stays
        var saved = Assert.Single(await FindReactionsAsync(postId));
        Assert.Equal(member, saved.MemberId);
        Assert.Equal(chosenAt, saved.CreatedAt);

        // The second time there is nothing left to remove, and the answer is the same
        for (var time = 0; time < 2; time++)
        {
            using var response = await device.SendAsync(HttpMethod.Delete, GetPath(postId));
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var post = await _uploads.ReadAsync(response);
            Assert.Equal(JsonValueKind.Null, post.GetProperty("myReaction").ValueKind);
            Assert.Empty(GetCounts(post));
        }

        Assert.Empty(await ListAsync(device, postId));
        Assert.Empty(await FindReactionsAsync(postId));
    }

    [Fact]
    public async Task Choose_SomethingElse_IsRefusedAndKeepsTheChoice()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await _posts.AddByAsync(author);
        await ChooseAsync(device, postId, "wow");

        foreach (var body in new object[]
        {
            new { kind = "angry" },
            new { kind = "0" },
            new { kind = "Heart" },
            new { kind = "heart,like" },
            new { kind = "" },
            new { },
        })
        {
            using var response = await SendAsync(device, postId, body);
            await _uploads.AssertRefusedAsync(response, HttpStatusCode.BadRequest, "reaction_unknown");
        }

        using (var number = await SendAsync(device, postId, new { kind = 1 }))
        {
            Assert.Equal(HttpStatusCode.BadRequest, number.StatusCode);
        }

        Assert.Equal([("Tester", "wow")], await ListAsync(device, postId));
    }

    [Fact]
    public async Task ChooseAndRemove_BySeveralPeople_ShowsHowManyAndWho()
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (author, authorDevice) = await _uploads.EnterAsync();
        using var _ = authorDevice;
        var (aunt, auntDevice) = await _uploads.EnterAsync();
        using var __ = auntDevice;
        var postId = await _posts.AddByAsync(author);
        var otherPostId = await _posts.AddByAsync(author);
        await ChooseAsync(auntDevice, otherPostId, "sad");

        await ChooseAsync(admin, postId, "wow");
        _clock.Advance(TimeSpan.FromMinutes(1));
        await ChooseAsync(auntDevice, postId, "heart");
        _clock.Advance(TimeSpan.FromMinutes(1));
        await ChooseAsync(authorDevice, postId, "heart");
        await RenameAsync(author, "Invented Author");
        await RenameAsync(aunt, "Invented Aunt");

        // In the order of the five, and for one of them the first who chose it first
        (string?, string?)[] all =
            [("Invented Aunt", "heart"), ("Invented Author", "heart"), (AdminAccount.USERNAME, "wow")];
        foreach (var (device, mine) in new[] { (admin, "wow"), (auntDevice, "heart"), (authorDevice, "heart") })
        {
            Assert.Equal(all, await ListAsync(device, postId));
            using var response = await device.SendAsync(HttpMethod.Get, $"/api/posts/{postId}");
            var post = await _uploads.ReadAsync(response);
            Assert.Equal(mine, post.GetProperty("myReaction").GetString());
            Assert.Equal(new Dictionary<string, int> { ["heart"] = 2, ["wow"] = 1 }, GetCounts(post));
        }

        // Only the person's own, and only under this post
        using (var removed = await auntDevice.SendAsync(HttpMethod.Delete, GetPath(postId)))
        {
            Assert.Equal(HttpStatusCode.OK, removed.StatusCode);
        }

        Assert.Equal(all[1..], await ListAsync(auntDevice, postId));
        Assert.Equal([("Invented Aunt", "sad")], await ListAsync(auntDevice, otherPostId));
    }

    [Fact]
    public async Task Choose_SameRequestAgain_ChangesNothing()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await _posts.AddByAsync(author);
        var chosenAt = _clock.GetUtcNow();
        var first = await ChooseAsync(device, postId, "laugh");

        _clock.Advance(TimeSpan.FromMinutes(1));
        var second = await ChooseAsync(device, postId, "laugh");

        Assert.Equal(first.GetRawText(), second.GetRawText());
        Assert.Equal(chosenAt, Assert.Single(await FindReactionsAsync(postId)).CreatedAt);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Choose_AtTheSameMoment_LeavesOneReaction(bool isEachDifferent)
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await _posts.AddByAsync(author);

        await Task.WhenAll(Enumerable.Range(0, SAME_MOMENT).Select(number =>
            ChooseAsync(device, postId, isEachDifferent == true ? _kinds[number % _kinds.Length] : "like")));

        var saved = Assert.Single(await FindReactionsAsync(postId));
        if (isEachDifferent == false)
        {
            Assert.Equal(ReactionKind.Like, saved.Kind);
        }
    }

    [Fact]
    public async Task ChooseRemoveAndList_UnknownPostOrPostWithoutPhotos_IsNotFound()
    {
        var (author, device) = await _uploads.EnterAsync();
        using var _ = device;
        var emptied = await _posts.AddByAsync(author);
        await _posts.EmptyAsync(emptied);

        foreach (var postId in new[] { Guid.NewGuid(), emptied })
        {
            foreach (var response in new[]
            {
                await SendAsync(device, postId, new { kind = "heart" }),
                await device.SendAsync(HttpMethod.Delete, GetPath(postId)),
                await device.SendAsync(HttpMethod.Get, GetListPath(postId)),
            })
            {
                await _uploads.AssertRefusedAsync(response, HttpStatusCode.NotFound, "post_not_found");
                response.Dispose();
            }
        }
    }

    [Fact]
    public async Task Choose_OnAPostThatIsBeingDeleted_WaitsAndSavesNothing()
    {
        var (author, _) = await _people.AddAsync();
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var postId = await _posts.AddByAsync(author);
        await using var blocker = _database.CreateContext();
        await using var transaction = await blocker.Database.BeginTransactionAsync(Cancellation);
        await blocker.Posts.Where(post => post.Id == postId).ExecuteDeleteAsync(Cancellation);

        var choosing = SendAsync(device, postId, new { kind = "heart" });
        await _uploads.WaitUntilAsync(
            async () => await _database.CountWaitingForALockAsync() == 1, "the reaction waits for the deletion");
        await transaction.CommitAsync(Cancellation);

        using var response = await choosing;
        await _uploads.AssertRefusedAsync(response, HttpStatusCode.NotFound, "post_not_found");
        Assert.Empty(await FindReactionsAsync(postId));
    }

    [Fact]
    public async Task Revoke_APersonWhoReacted_KeepsTheirReactionAndRefusesTheirRequests()
    {
        var (author, authorDevice) = await _uploads.EnterAsync();
        using var _ = authorDevice;
        var (cousin, device) = await _uploads.EnterAsync();
        using var __ = device;
        var postId = await _posts.AddByAsync(author);
        await ChooseAsync(device, postId, "heart");
        await RenameAsync(cousin, LOGGED_NAME);

        await _people.RevokeAsync(cousin);

        foreach (var response in new[]
        {
            await SendAsync(device, postId, new { kind = "sad" }),
            await device.SendAsync(HttpMethod.Delete, GetPath(postId)),
            await device.SendAsync(HttpMethod.Get, GetListPath(postId)),
        })
        {
            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
            response.Dispose();
        }

        Assert.Equal([(LOGGED_NAME, "heart")], await ListAsync(authorDevice, postId));
        Assert.NotEmpty(_factory.Logs.Entries);
        Assert.All(_factory.Logs.Entries, entry =>
            Assert.DoesNotContain(LOGGED_NAME, $"{entry.Message} {entry.Exception}", StringComparison.Ordinal));
    }

    private static string GetPath(Guid postId)
    {
        return $"/api/posts/{postId}/reaction";
    }

    private static string GetListPath(Guid postId)
    {
        return $"/api/posts/{postId}/reactions";
    }

    private Task<HttpResponseMessage> SendAsync(Device device, Guid postId, object body)
    {
        return device.SendAsync(HttpMethod.Put, GetPath(postId), JsonContent.Create(body));
    }

    private async Task<JsonElement> ChooseAsync(Device device, Guid postId, string kind)
    {
        using var response = await SendAsync(device, postId, new { kind });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await _uploads.ReadAsync(response);
    }

    private async Task<(string? Name, string? Kind)[]> ListAsync(Device device, Guid postId)
    {
        using var response = await device.SendAsync(HttpMethod.Get, GetListPath(postId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await _uploads.ReadAsync(response)).GetProperty("reactions").EnumerateArray()
            .Select(row => (row.GetProperty("name").GetString(), row.GetProperty("kind").GetString()))
            .ToArray();
    }

    private static Dictionary<string, int> GetCounts(JsonElement post)
    {
        return post.GetProperty("reactions").EnumerateObject()
            .ToDictionary(reaction => reaction.Name, reaction => reaction.Value.GetInt32());
    }

    private async Task<List<Reaction>> FindReactionsAsync(Guid postId)
    {
        await using var context = _database.CreateContext();
        return await context.Reactions.AsNoTracking()
            .Where(reaction => reaction.PostId == postId).ToListAsync(Cancellation);
    }

    private async Task RenameAsync(Guid memberId, string name)
    {
        await using var context = _database.CreateContext();
        Assert.Equal(1, await context.Database.ExecuteSqlAsync(
            $"UPDATE members SET name = {name} WHERE id = {memberId}", Cancellation));
    }
}
