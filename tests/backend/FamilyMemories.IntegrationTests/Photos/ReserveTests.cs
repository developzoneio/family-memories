using System.Net;
using FamilyMemories.Application.Photos;
using FamilyMemories.Domain.Photos;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// Uploads stop while the photo disk has less than the reserve, and everything else goes on (SPEC-005 FR-502, FR-517,
/// NFR-504; plan §5, DEC-512, R-511). The free space is simulated: no test fills a real disk.
/// </summary>
public sealed class ReserveTests(SharedDatabaseFixture shared) : IAsyncLifetime
{
    // 10 GiB (DEC-512)
    private const long RESERVE_BYTES = 10_737_418_240;

    private const int MAX_BYTES = 26_214_400;
    private const string STORAGE_FULL = "photo_storage_full";

    private readonly MigratedDatabase _database = new(shared);
    private readonly FakePhotoDisk _disk = new(RESERVE_BYTES - 1);

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public ValueTask InitializeAsync()
    {
        return _database.InitializeAsync();
    }

    public ValueTask DisposeAsync()
    {
        return _database.DisposeAsync();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Upload_OneByteBelowTheReserve_IsRefusedAndLeavesNothing(bool isLargest)
    {
        var photo = isLargest == true
            ? TestPhotos.Instance.CreateJpegOfLength(MAX_BYTES)
            : TestPhotos.Instance.CreateJpeg();
        using var factory = CreateFactory(runWorker: false);
        var uploads = CreateUploads(factory);
        var (_, device) = await uploads.EnterAsync();
        using var _ = device;

        using var response = await uploads.SendAsync(device, photo);

        await uploads.AssertRefusedAsync(response, HttpStatusCode.InsufficientStorage, STORAGE_FULL);
        Assert.Empty(uploads.FindFiles("incoming"));
        Assert.Empty(uploads.FindFiles("originals"));
        await using var context = _database.CreateContext();
        Assert.Equal(0, await context.Photos.CountAsync(Cancellation));
    }

    [Fact]
    public async Task Upload_WithExactlyTheReserve_IsStoredAgain()
    {
        using var factory = CreateFactory(runWorker: false);
        var uploads = CreateUploads(factory);
        var (_, device) = await uploads.EnterAsync();
        using var _ = device;
        using var refused = await uploads.SendAsync(device, TestPhotos.Instance.CreateJpeg());
        await uploads.AssertRefusedAsync(refused, HttpStatusCode.InsufficientStorage, STORAGE_FULL);

        // Uploads resume by themselves, without a restart
        _disk.FreeBytes = RESERVE_BYTES;
        await uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());

        Assert.Single(uploads.FindFiles("originals"));
    }

    [Fact]
    public async Task BelowTheReserve_ListingViewingRetryingDeletingAndRenditionsGoOn()
    {
        _disk.FreeBytes = RESERVE_BYTES;
        using var factory = CreateFactory(runWorker: true);
        var uploads = CreateUploads(factory);
        var (_, device) = await uploads.EnterAsync();
        using var _ = device;
        var deleted = await uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        var retried = await uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        await WaitForAsync(uploads, deleted, PhotoState.Ready);
        await WaitForAsync(uploads, retried, PhotoState.Ready);
        await FailAsync(uploads, retried);

        _disk.FreeBytes = RESERVE_BYTES - 1;
        using var refused = await uploads.SendAsync(device, TestPhotos.Instance.CreateJpeg());
        using var retry = await device.SendAsync(HttpMethod.Post, $"{Uploads.PATH}/{retried}/retry");
        await WaitForAsync(uploads, retried, PhotoState.Ready);
        using var list = await device.SendAsync(HttpMethod.Get, Uploads.MINE_PATH);
        using var small = await device.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{retried}/small");
        using var delete = await device.SendAsync(HttpMethod.Delete, $"{Uploads.PATH}/{deleted}");

        await uploads.AssertRefusedAsync(refused, HttpStatusCode.InsufficientStorage, STORAGE_FULL);
        Assert.Equal(HttpStatusCode.NoContent, retry.StatusCode);
        Assert.Equal(2, uploads.FindFiles("renditions").Length);
        Assert.Equal(HttpStatusCode.OK, list.StatusCode);
        Assert.Equal(2, (await uploads.ReadAsync(list)).GetArrayLength());
        Assert.Equal(HttpStatusCode.OK, small.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);
        Assert.Single(uploads.FindFiles("originals"));
    }

    [Fact]
    public async Task Upload_BelowTheReserve_LogsTheFreeBytesAndNoFileName()
    {
        using var factory = CreateFactory(runWorker: false);
        var uploads = CreateUploads(factory);
        var (_, device) = await uploads.EnterAsync();
        using var _ = device;

        using var response = await uploads.SendAsync(device, TestPhotos.Instance.CreateJpeg());

        await uploads.AssertRefusedAsync(response, HttpStatusCode.InsufficientStorage, STORAGE_FULL);
        var warning = Assert.Single(
            factory.Logs.Entries,
            entry => entry.Level == LogLevel.Warning && entry.Category == typeof(PhotoService).FullName);
        Assert.Contains($"FreeBytes={RESERVE_BYTES - 1}", warning.Message, StringComparison.Ordinal);
        Assert.DoesNotContain(
            factory.Logs.Entries,
            entry => $"{entry.Message} {entry.Exception}".Contains(
                Path.GetFileNameWithoutExtension(Uploads.FILE_NAME), StringComparison.OrdinalIgnoreCase));
    }

    private ApiFactory CreateFactory(bool runWorker)
    {
        return new ApiFactory(_database.ConnectionString)
        {
            PasswordHasher = new FakePasswordHasher(),
            PhotoDisk = _disk,
            RunPhotoWorker = runWorker,
        };
    }

    private Uploads CreateUploads(ApiFactory factory)
    {
        return new Uploads(factory, new People(_database, TimeProvider.System));
    }

    /// <summary>
    /// Leaves a photo as the worker does after its last try, without its renditions.
    /// </summary>
    private async Task FailAsync(Uploads uploads, Guid id)
    {
        foreach (var file in uploads.FindFiles("renditions"))
        {
            if (Path.GetFileName(file).StartsWith($"{id}", StringComparison.Ordinal) == true)
            {
                File.Delete(file);
            }
        }

        await using var context = _database.CreateContext();
        await context.Database.ExecuteSqlAsync(
            $"""
            UPDATE photos SET state = 'Failed', attempts = 3, next_attempt_at = NULL, locked_until = created_at,
                failure = 'undecodable', renditions_bytes = NULL
            WHERE id = {id}
            """,
            Cancellation);
    }

    private Task WaitForAsync(Uploads uploads, Guid id, PhotoState state)
    {
        return uploads.WaitUntilAsync(
            async () =>
            {
                await using var context = _database.CreateContext();
                var photo = await context.Photos.SingleAsync(photo => photo.Id == id, Cancellation);
                return photo.State == state;
            },
            $"photo {id} to become {state}");
    }
}
