using System.Net;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// The space that the photos use, for the Admin only (SPEC-005 FR-517, AT-512).
/// </summary>
public sealed class StorageTests(MigratedDatabase database) : IClassFixture<MigratedDatabase>
{
    private const string STORAGE_PATH = "/api/admin/storage";

    [Fact]
    public async Task Get_Storage_ReportsUsedAndFreeBytesToTheAdminOnly()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        using var factory = new ApiFactory(database.ConnectionString) { PasswordHasher = new FakePasswordHasher() };
        var uploads = new Uploads(factory, new People(database, TimeProvider.System));
        var account = new AdminAccount(factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (_, member) = await uploads.EnterAsync();
        using var _ = member;

        using var empty = await admin.SendAsync(HttpMethod.Get, STORAGE_PATH);
        var before = await uploads.ReadAsync(empty);
        Assert.Equal(0, before.GetProperty("originalsBytes").GetInt64());
        Assert.Equal(0, before.GetProperty("renditionsBytes").GetInt64());

        var (jpeg, png) = (TestPhotos.Instance.CreateJpeg(), TestPhotos.Instance.CreatePng());
        var ready = await uploads.StoreAsync(member, jpeg);
        await uploads.StoreAsync(admin, png);
        await using (var context = database.CreateContext())
        {
            await context.Database.ExecuteSqlAsync(
                $"UPDATE photos SET renditions_bytes = 5000000000 WHERE id = {ready}", cancellationToken);
        }

        using var refused = await member.SendAsync(HttpMethod.Get, STORAGE_PATH);
        using var response = await admin.SendAsync(HttpMethod.Get, STORAGE_PATH);

        Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var storage = await uploads.ReadAsync(response);
        Assert.Equal(jpeg.Length + png.Length, storage.GetProperty("originalsBytes").GetInt64());
        Assert.Equal(5_000_000_000, storage.GetProperty("renditionsBytes").GetInt64());

        // Other programs use the same disk meanwhile
        var free = new DriveInfo(factory.PhotoFolder).AvailableFreeSpace;
        Assert.InRange(storage.GetProperty("freeBytes").GetDouble(), free * 0.9, free * 1.1);
    }

    /// <summary>
    /// Low below 50 GiB, Stopped below 10 GiB (DEC-512).
    /// </summary>
    [Theory]
    [InlineData(53_687_091_200, "Enough")]
    [InlineData(53_687_091_199, "Low")]
    [InlineData(10_737_418_240, "Low")]
    [InlineData(10_737_418_239, "Stopped")]
    public async Task Get_Storage_GivesTheLevelOfTheFreeSpace(long freeBytes, string level)
    {
        using var factory = new ApiFactory(database.ConnectionString)
        {
            PasswordHasher = new FakePasswordHasher(),
            PhotoDisk = new FakePhotoDisk(freeBytes),
        };
        var uploads = new Uploads(factory, new People(database, TimeProvider.System));
        var account = new AdminAccount(factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();

        using var response = await admin.SendAsync(HttpMethod.Get, STORAGE_PATH);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var storage = await uploads.ReadAsync(response);
        Assert.Equal(freeBytes, storage.GetProperty("freeBytes").GetInt64());
        Assert.True(storage.TryGetProperty("level", out var answer), "The answer has no level");
        Assert.Equal(level, answer.GetString());
    }
}
