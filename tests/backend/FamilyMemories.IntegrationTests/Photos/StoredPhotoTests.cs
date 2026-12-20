using System.Net;
using FamilyMemories.Domain.Photos;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using FamilyMemories.IntegrationTests.Posts;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// Showing, retrying and deleting a stored photo (SPEC-005 AT-508, AT-509; plan §5), and who may open it (SPEC-007
/// AT-715, AT-725; plan §4). The renditions are invented files.
/// </summary>
public sealed class StoredPhotoTests : IClassFixture<MigratedDatabase>, IDisposable
{
    private const string NOT_CACHED = "no-store";

    private static readonly byte[] _small = [1, 2, 3];
    private static readonly byte[] _large = [4, 5, 6, 7];

    private readonly MigratedDatabase _database;
    private readonly TestClock _clock = new();
    private readonly ApiFactory _factory;
    private readonly People _people;
    private readonly Uploads _uploads;
    private readonly TestPosts _posts;

    public StoredPhotoTests(MigratedDatabase database)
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

    public void Dispose()
    {
        _factory.Dispose();
    }

    [Fact]
    public async Task Get_RenditionOfAPhoto_IsSentToItsUploaderAndOnceItIsPostedToEveryone()
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (_, uploader) = await _uploads.EnterAsync();
        using var _ = uploader;
        var (_, other) = await _uploads.EnterAsync();
        using var __ = other;
        var id = await StoreReadyAsync(uploader);
        var alsoPosted = await StoreReadyAsync(uploader);
        var neverPosted = await StoreReadyAsync(uploader);

        await AssertServedAsync(uploader, id);
        await AssertHiddenAsync(other, id);
        await AssertHiddenAsync(admin, id);

        var post = await _posts.AddAsync(id, alsoPosted);

        foreach (var device in new[] { uploader, other, admin })
        {
            await AssertServedAsync(device, id);
            await AssertServedAsync(device, alsoPosted);
        }

        await AssertHiddenAsync(other, neverPosted);
        await AssertHiddenAsync(admin, neverPosted);

        await _posts.DeleteAsync(post);

        await AssertServedAsync(uploader, id);
        await AssertHiddenAsync(other, id);
        await AssertHiddenAsync(admin, id);
    }

    [Fact]
    public async Task Get_EveryRouteOfAPostedPhoto_NeverSendsTheOriginal()
    {
        var (_, uploader) = await _uploads.EnterAsync();
        using var _ = uploader;
        var id = await StoreReadyAsync(uploader);
        await _posts.AddAsync(id);
        var original = await File.ReadAllBytesAsync(
            Assert.Single(_uploads.FindFiles("originals")), TestContext.Current.CancellationToken);
        var addresses = _factory.FindRoutes()
            .Where(route => route.Method == HttpMethod.Get
                && route.Address.StartsWith($"{Uploads.PATH}/", StringComparison.Ordinal))
            .Select(route => route.Address.Replace("{id}", id.ToString(), StringComparison.Ordinal))
            .ToList();

        Assert.Contains($"{Uploads.PATH}/{id}/large", addresses);
        foreach (var address in addresses)
        {
            using var response = await uploader.SendAsync(HttpMethod.Get, address);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.NotEqual(
                original, await response.Content.ReadAsByteArrayAsync(TestContext.Current.CancellationToken));
        }
    }

    [Theory]
    [InlineData("small")]
    [InlineData("large")]
    public async Task Get_RenditionThatDoesNotExist_IsNotFoundAndNotCached(string size)
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var processing = await _uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        var lost = await StoreReadyAsync(device);
        foreach (var file in _uploads.FindFiles("renditions"))
        {
            File.Delete(file);
        }

        foreach (var id in new[] { processing, lost, Guid.NewGuid() })
        {
            using var response = await device.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{id}/{size}");

            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
            Assert.Equal(NOT_CACHED, response.Headers.CacheControl?.ToString());
        }
    }

    [Fact]
    public async Task Get_RenditionOfAPhotoStillInWork_IsNotFound()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var id = await StoreReadyAsync(device);
        await using (var context = _database.CreateContext())
        {
            await context.Database.ExecuteSqlAsync(
                $"UPDATE photos SET state = 'Processing' WHERE id = {id}", TestContext.Current.CancellationToken);
        }

        using var response = await device.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{id}/small");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Retry_FailedPhoto_StartsAgainWithAllItsTries()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var id = await StoreFailedAsync(device);
        _clock.Advance(TimeSpan.FromHours(1));

        Assert.Equal(HttpStatusCode.NoContent, await RetryAsync(device, id));

        var photo = (await FindAsync(id))!;
        Assert.Equal(PhotoState.Processing, photo.State);
        Assert.Equal(0, photo.Attempts);
        Assert.Equal(_clock.GetUtcNow(), photo.NextAttemptAt);
        Assert.Null(photo.LockedUntil);
        Assert.Null(photo.Failure);
    }

    [Fact]
    public async Task Retry_PhotoThatHasNotFailed_ChangesNothing()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var processing = await _uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        var ready = await StoreReadyAsync(device);
        var before = new[] { await FindAsync(processing), await FindAsync(ready) };
        _clock.Advance(TimeSpan.FromHours(1));

        Assert.Equal(HttpStatusCode.NoContent, await RetryAsync(device, processing));
        Assert.Equal(HttpStatusCode.NoContent, await RetryAsync(device, ready));

        Assert.Equivalent(before, new[] { await FindAsync(processing), await FindAsync(ready) }, strict: true);
    }

    [Fact]
    public async Task Retry_PhotoOfSomeoneElse_IsNotFound()
    {
        var (_, uploader) = await _uploads.EnterAsync();
        using var _ = uploader;
        var (_, other) = await _uploads.EnterAsync();
        using var __ = other;
        var id = await StoreFailedAsync(uploader);

        Assert.Equal(HttpStatusCode.NotFound, await RetryAsync(other, id));
        Assert.Equal(HttpStatusCode.NotFound, await RetryAsync(other, Guid.NewGuid()));

        Assert.Equal(PhotoState.Failed, (await FindAsync(id))!.State);
    }

    [Fact]
    public async Task Delete_OwnPhoto_RemovesTheRowAndTheFiles()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var id = await StoreReadyAsync(device);
        var kept = await _uploads.StoreAsync(device, TestPhotos.Instance.CreatePng());

        Assert.Equal(HttpStatusCode.NoContent, await DeleteAsync(device, id));

        Assert.Null(await FindAsync(id));
        Assert.NotNull(await FindAsync(kept));
        Assert.Contains(kept.ToString(), Assert.Single(_uploads.FindFiles("originals")), StringComparison.Ordinal);
        Assert.Empty(_uploads.FindFiles("renditions"));
        using var small = await device.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{id}/small");
        Assert.Equal(HttpStatusCode.NotFound, small.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, await DeleteAsync(device, id));
    }

    [Fact]
    public async Task Delete_PhotoWithoutRenditions_LogsNoProblem()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var id = await _uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());

        Assert.Equal(HttpStatusCode.NoContent, await DeleteAsync(device, id));

        Assert.Empty(_uploads.FindFiles("originals"));
        Assert.DoesNotContain(
            _factory.Logs.Entries,
            entry => entry.Level >= LogLevel.Warning
                && entry.Category.StartsWith("FamilyMemories", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Delete_PhotoOfSomeoneElse_IsNotFoundForAMemberButWorksForTheAdmin()
    {
        var account = new AdminAccount(_factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (_, uploader) = await _uploads.EnterAsync();
        using var _ = uploader;
        var (_, other) = await _uploads.EnterAsync();
        using var __ = other;
        var id = await StoreReadyAsync(uploader);

        Assert.Equal(HttpStatusCode.NotFound, await DeleteAsync(other, id));
        Assert.NotNull(await FindAsync(id));
        Assert.Single(_uploads.FindFiles("originals"));

        Assert.Equal(HttpStatusCode.NoContent, await DeleteAsync(admin, id));
        Assert.Null(await FindAsync(id));
        Assert.Empty(_uploads.FindFiles("originals"));
    }

    [Fact]
    public async Task Delete_ByAPersonWhoWasRevoked_IsRefusedAndThePhotoStaysTheirs()
    {
        var (personId, device) = await _uploads.EnterAsync();
        using var _ = device;
        var id = await StoreReadyAsync(device);
        await _people.RevokeAsync(personId);

        Assert.Equal(HttpStatusCode.Unauthorized, await DeleteAsync(device, id));
        using var small = await device.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{id}/small");

        Assert.Equal(HttpStatusCode.Unauthorized, small.StatusCode);
        Assert.Equal(personId, (await FindAsync(id))!.UploaderId);
        Assert.Single(_uploads.FindFiles("originals"));
    }

    [Fact]
    public async Task Delete_WithAFileInUse_SucceedsAndLogsTheIdOfTheLeftover()
    {
        Assert.SkipUnless(OperatingSystem.IsWindows(), "Only Windows refuses to delete a file that is in use");
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var id = await StoreReadyAsync(device);

        using (new FileStream(
            Assert.Single(_uploads.FindFiles("originals")), FileMode.Open, FileAccess.Read, FileShare.None))
        {
            Assert.Equal(HttpStatusCode.NoContent, await DeleteAsync(device, id));
        }

        Assert.Null(await FindAsync(id));
        Assert.Empty(_uploads.FindFiles("renditions"));
        Assert.Contains(_factory.Logs.Entries, entry => entry.Level == LogLevel.Error
            && entry.Message.Contains($"PhotoId={id}", StringComparison.Ordinal));
    }

    private async Task<HttpStatusCode> RetryAsync(Device device, Guid id)
    {
        using var response = await device.SendAsync(HttpMethod.Post, $"{Uploads.PATH}/{id}/retry");
        return response.StatusCode;
    }

    private async Task<HttpStatusCode> DeleteAsync(Device device, Guid id)
    {
        using var response = await device.SendAsync(HttpMethod.Delete, $"{Uploads.PATH}/{id}");
        return response.StatusCode;
    }

    private async Task AssertServedAsync(Device device, Guid id)
    {
        using var small = await device.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{id}/small");
        using var large = await device.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{id}/large");

        await AssertRenditionAsync(small, _small);
        await AssertRenditionAsync(large, _large);
    }

    /// <summary>
    /// The answer is the one for a photo that does not exist, and is not kept by the browser.
    /// </summary>
    private async Task AssertHiddenAsync(Device device, Guid id)
    {
        foreach (var size in new[] { "small", "large" })
        {
            using var hidden = await device.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{id}/{size}");
            using var unknown = await device.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{Guid.NewGuid()}/{size}");

            Assert.Equal(HttpStatusCode.NotFound, hidden.StatusCode);
            Assert.Equal(NOT_CACHED, hidden.Headers.CacheControl?.ToString());
            Assert.Equal(await DescribeAsync(unknown), await DescribeAsync(hidden));
        }
    }

    private async Task<string> DescribeAsync(HttpResponseMessage response)
    {
        var problem = await _uploads.ReadAsync(response);

        // Every answer has a trace ID of its own
        return string.Join(", ", problem.EnumerateObject()
            .Where(property => property.Name != "traceId")
            .Select(property => $"{property.Name}={property.Value}"));
    }

    private async Task AssertRenditionAsync(HttpResponseMessage response, byte[] content)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("image/webp", response.Content.Headers.ContentType?.ToString());

        // The client puts the parts in an order of its own
        Assert.Equal(
            ["immutable", "max-age=31536000", "private"],
            response.Headers.CacheControl!.ToString().Split(", ").Order(StringComparer.Ordinal));
        Assert.Equal("nosniff", Assert.Single(response.Headers.GetValues("X-Content-Type-Options")));
        Assert.Equal(content, await response.Content.ReadAsByteArrayAsync(TestContext.Current.CancellationToken));
    }

    private async Task<Guid> StoreReadyAsync(Device device)
    {
        var id = await _uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        var folder = Path.Combine(_factory.PhotoFolder, "renditions", "2030", "01");
        Directory.CreateDirectory(folder);
        await File.WriteAllBytesAsync(
            Path.Combine(folder, $"{id}-s.webp"), _small, TestContext.Current.CancellationToken);
        await File.WriteAllBytesAsync(
            Path.Combine(folder, $"{id}-l.webp"), _large, TestContext.Current.CancellationToken);
        await using var context = _database.CreateContext();
        await context.Database.ExecuteSqlAsync(
            $"UPDATE photos SET state = 'Ready', next_attempt_at = NULL WHERE id = {id}",
            TestContext.Current.CancellationToken);
        return id;
    }

    private async Task<Guid> StoreFailedAsync(Device device)
    {
        var id = await _uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        await using var context = _database.CreateContext();
        await context.Database.ExecuteSqlAsync(
            $"""
            UPDATE photos SET state = 'Failed', attempts = 3, next_attempt_at = NULL, locked_until = created_at,
                failure = 'undecodable'
            WHERE id = {id}
            """,
            TestContext.Current.CancellationToken);
        return id;
    }

    private async Task<Photo?> FindAsync(Guid id)
    {
        await using var context = _database.CreateContext();
        return await context.Photos.SingleOrDefaultAsync(
            photo => photo.Id == id, TestContext.Current.CancellationToken);
    }
}
