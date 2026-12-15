using System.Net;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// What goes wrong on the way, on the real web server: the one for tests has no request limit and no connection to
/// lose (SPEC-005 FR-504, FR-505; plan §5).
/// </summary>
public sealed class InterruptedUploadTests : IClassFixture<MigratedDatabase>, IDisposable
{
    private const int OVER_THE_REQUEST_LIMIT = 27_262_977;

    private readonly TestPhotos _photos = TestPhotos.Instance;
    private readonly MigratedDatabase _database;
    private readonly ApiFactory _factory;
    private readonly Uploads _uploads;

    public InterruptedUploadTests(MigratedDatabase database)
    {
        _database = database;
        _factory = new ApiFactory(database.ConnectionString);
        _factory.UseKestrel(port: 0);
        _uploads = new Uploads(_factory, new People(database, TimeProvider.System));
    }

    public void Dispose()
    {
        _factory.Dispose();
    }

    [Fact]
    public async Task Upload_OfExactlyTheLimit_PassesTheRequestLimit()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;

        await _uploads.StoreAsync(device, _photos.CreateJpegOfLength(26_214_400));
    }

    [Fact]
    public async Task Upload_OverTheRequestLimit_IsRefused()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;

        // Otherwise the server closes the connection while the body is being sent, and the answer may not arrive
        device.WaitsBeforeSending = true;

        // The photo itself is small, so that only the limit of the whole request can refuse it
        using var form = _uploads.CreateForm(_photos.CreateJpeg());
        _uploads.Add(form, new byte[OVER_THE_REQUEST_LIMIT], "other", "other.bin");
        using var response = await device.SendAsync(HttpMethod.Post, Uploads.PATH, form);

        await _uploads.AssertRefusedAsync(response, HttpStatusCode.RequestEntityTooLarge, "photo_too_large");
        Assert.Empty(_uploads.FindFiles("originals"));
    }

    [Fact]
    public async Task Upload_WhoseConnectionDropsHalfway_LeavesNothing()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;
        using var content = new HalfContent(_uploads.CreateForm(_photos.CreateJpegOfLength(1_000_000)));

        var sending = device.SendAsync(HttpMethod.Post, Uploads.PATH, content);
        await _uploads.WaitUntilAsync(
            () => Task.FromResult(_uploads.FindFiles("incoming").Length == 1), "the upload had begun");
        content.Drop();

        await Assert.ThrowsAnyAsync<HttpRequestException>(() => sending);
        await _uploads.WaitUntilAsync(
            () => Task.FromResult(_uploads.FindFiles("incoming").Length == 0), "the part that arrived was deleted");
        Assert.Empty(_uploads.FindFiles("originals"));
    }

    [Fact]
    public async Task Upload_WhoseConnectionDropsAfterThePhotoArrived_IsStored()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (personId, device) = await _uploads.EnterAsync();

        // Holds the API at its last step
        await using var blocker = _database.CreateContext();
        await using var transaction = await blocker.Database.BeginTransactionAsync(cancellationToken);
        await blocker.Database.ExecuteSqlRawAsync("LOCK TABLE photos IN ACCESS EXCLUSIVE MODE", cancellationToken);
        var sending = _uploads.SendAsync(device, _photos.CreateJpeg());
        await _uploads.WaitUntilAsync(
            () => Task.FromResult(_uploads.FindFiles("originals").Length == 1), "the photo had arrived");

        // Closes the connection, and gives the API time to notice
        device.Dispose();
        await Assert.ThrowsAnyAsync<Exception>(() => sending);
        await Task.Delay(TimeSpan.FromMilliseconds(500), cancellationToken);
        await transaction.RollbackAsync(cancellationToken);

        await using var context = _database.CreateContext();
        await _uploads.WaitUntilAsync(
            () => context.Photos.AnyAsync(photo => photo.UploaderId == personId, cancellationToken),
            "the photo was stored");
    }

    /// <summary>
    /// Sends half of another content, and then the connection drops.
    /// </summary>
    private sealed class HalfContent : HttpContent
    {
        private readonly HttpContent _whole;
        private readonly TaskCompletionSource _dropped = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public HalfContent(HttpContent whole)
        {
            _whole = whole;
            Headers.ContentType = whole.Headers.ContentType;
        }

        public void Drop()
        {
            _dropped.SetException(new IOException("The connection dropped"));
        }

        protected override async Task SerializeToStreamAsync(Stream stream, TransportContext? context)
        {
            var content = await _whole.ReadAsByteArrayAsync();
            await stream.WriteAsync(content.AsMemory(..(content.Length / 2)));
            await stream.FlushAsync();
            await _dropped.Task;
        }

        protected override bool TryComputeLength(out long length)
        {
            length = _whole.Headers.ContentLength!.Value;
            return true;
        }

        protected override void Dispose(bool disposing)
        {
            _whole.Dispose();
            base.Dispose(disposing);
        }
    }
}
