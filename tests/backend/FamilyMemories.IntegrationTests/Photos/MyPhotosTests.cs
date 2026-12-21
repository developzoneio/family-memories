using System.Net;
using System.Text.Json;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using FamilyMemories.IntegrationTests.Posts;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// A person's own photos (SPEC-005 FR-510, AT-507), and whether they are posted (SPEC-007 plan §5).
/// </summary>
public sealed class MyPhotosTests : IClassFixture<MigratedDatabase>, IDisposable
{
    private readonly MigratedDatabase _database;
    private readonly TestClock _clock = new();
    private readonly ApiFactory _factory;
    private readonly Uploads _uploads;

    public MyPhotosTests(MigratedDatabase database)
    {
        _database = database;
        _factory = new ApiFactory(database.ConnectionString) { Clock = _clock };
        _uploads = new Uploads(_factory, new People(database, _clock));
    }

    public void Dispose()
    {
        _factory.Dispose();
    }

    [Fact]
    public async Task List_HoldsOnlyTheOwnPhotos_NewestFirst()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var (_, other) = await _uploads.EnterAsync();
        using var __ = other;
        var jpeg = TestPhotos.Instance.CreateJpeg();
        var first = await _uploads.StoreAsync(device, jpeg);
        await _uploads.StoreAsync(other, jpeg);
        _clock.Advance(TimeSpan.FromMinutes(1));
        var second = await _uploads.StoreAsync(device, jpeg);
        _clock.Advance(TimeSpan.FromMinutes(1));
        var third = await _uploads.StoreAsync(device, jpeg);
        await using (var context = _database.CreateContext())
        {
            await context.Database.ExecuteSqlAsync(
                $"UPDATE photos SET state = 'Ready', width = 48, height = 64 WHERE id = {second}", cancellationToken);
        }

        var list = await ListAsync(device);

        Assert.Equal([third, second, first], list.Select(photo => photo.GetProperty("id").GetGuid()));
        Assert.Equal(
            ["Processing", "Ready", "Processing"], list.Select(photo => photo.GetProperty("state").GetString()));
        Assert.Equal(48, list[1].GetProperty("width").GetInt32());
        Assert.Equal(64, list[1].GetProperty("height").GetInt32());
        Assert.Equal(JsonValueKind.Null, list[0].GetProperty("width").ValueKind);
        Assert.All(list, photo => Assert.Equal(JsonValueKind.Null, photo.GetProperty("postId").ValueKind));
        Assert.All(list, photo => Assert.Equal(0, photo.GetProperty("postPhotoCount").GetInt32()));
        Assert.Equal(6, list[0].EnumerateObject().Count());
    }

    [Fact]
    public async Task List_PhotosInAPost_SayWhichPostAndHowManyPhotosItHas()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        var jpeg = TestPhotos.Instance.CreateJpeg();
        var posted = new[]
        {
            await _uploads.StoreAsync(device, jpeg),
            await _uploads.StoreAsync(device, jpeg),
            await _uploads.StoreAsync(device, jpeg),
        };
        var alone = await _uploads.StoreAsync(device, jpeg);
        var postId = await new TestPosts(_database, _clock).AddAsync(posted);

        var list = (await ListAsync(device)).ToDictionary(photo => photo.GetProperty("id").GetGuid());

        foreach (var id in posted)
        {
            Assert.Equal(postId, list[id].GetProperty("postId").GetGuid());
            Assert.Equal(3, list[id].GetProperty("postPhotoCount").GetInt32());
        }

        Assert.Equal(JsonValueKind.Null, list[alone].GetProperty("postId").ValueKind);
        Assert.Equal(0, list[alone].GetProperty("postPhotoCount").GetInt32());
    }

    [Fact]
    public async Task List_WithoutPhotos_IsEmpty()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;

        Assert.Empty(await ListAsync(device));
    }

    private async Task<JsonElement[]> ListAsync(Device device)
    {
        using var response = await device.SendAsync(HttpMethod.Get, Uploads.MINE_PATH);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await _uploads.ReadAsync(response)).EnumerateArray().ToArray();
    }
}
