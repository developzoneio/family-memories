using System.Diagnostics;
using System.Net;
using FamilyMemories.Api.Health;
using FamilyMemories.Domain.Photos;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using ImageMagick;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Photos;

public sealed class PhotoLoadTests(SharedDatabaseFixture shared) : IAsyncLifetime
{
    private readonly MigratedDatabase _database = new(shared);

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public ValueTask InitializeAsync()
    {
        return _database.InitializeAsync();
    }

    public ValueTask DisposeAsync()
    {
        return _database.DisposeAsync();
    }

    [Fact]
    public async Task Readiness_StaysHealthyWhileTwentyPhotosUploadAndRender()
    {
        using var factory = CreateFactory();
        using var readiness = factory.CreateClient();
        var uploads = new Uploads(factory, new People(_database, TimeProvider.System));
        var (uploader, device) = await uploads.EnterAsync();
        using var _ = device;
        var photo = TestPhotos.Instance.CreateJpegOfLength(256 * 1024);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var sending = Enumerable.Range(0, 20).Select(_ => SendPausedAsync()).ToArray();

        try
        {
            await uploads.WaitUntilAsync(
                () => Task.FromResult(uploads.FindFiles("incoming").Length == sending.Length),
                "all twenty requests were writing their photo");
            Assert.All(sending, request => Assert.False(request.IsCompleted));
            await AssertHealthyAsync(readiness);
        }
        finally
        {
            release.TrySetResult();
        }

        await Task.WhenAll(sending);
        await uploads.WaitUntilAsync(async () =>
        {
            await AssertHealthyAsync(readiness);
            await using var context = _database.CreateContext();
            var ready = await context.Photos.CountAsync(
                row => row.UploaderId == uploader && row.State == PhotoState.Ready, Cancellation);
            return ready == sending.Length;
        }, "all twenty renditions were published");
        Assert.Equal(60, uploads.FindFiles("renditions").Length);

        async Task SendPausedAsync()
        {
            using var content = new PausedContent(uploads.CreateForm(photo), release.Task);
            using var response = await device.SendAsync(HttpMethod.Post, Uploads.PATH, content);
            Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        }
    }

    [Fact]
    public async Task Renditions_ForA48Megapixel25MegabytePhotoAreReadyWithinOneMinute()
    {
        byte[] photo;
        using (var source = new MagickImage(MagickColors.Orange, 8000, 6000))
        {
            photo = source.ToByteArray(MagickFormat.Jpeg);
        }

        // The trailing bytes reach the exact upload limit without changing the JPEG's pixels.
        Assert.True(photo.Length < PhotoLimits.MAX_BYTES);
        Array.Resize(ref photo, PhotoLimits.MAX_BYTES);
        using var factory = CreateFactory();
        var uploads = new Uploads(factory, new People(_database, TimeProvider.System));
        var (_, device) = await uploads.EnterAsync();
        using var _ = device;

        var id = await uploads.StoreAsync(device, photo);
        var elapsed = Stopwatch.StartNew();
        while (elapsed.Elapsed < TimeSpan.FromMinutes(1))
        {
            using var small = await device.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{id}/small");
            using var medium = await device.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{id}/medium");
            using var large = await device.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{id}/large");
            if (small.StatusCode == HttpStatusCode.OK && medium.StatusCode == HttpStatusCode.OK
                && large.StatusCode == HttpStatusCode.OK)
            {
                elapsed.Stop();
                TestContext.Current.TestOutputHelper?.WriteLine(
                    $"All 48 MP renditions were served after {elapsed.Elapsed.TotalSeconds:F2} s.");
                Assert.True(elapsed.Elapsed < TimeSpan.FromMinutes(1));
                Assert.Equal("image/webp", small.Content.Headers.ContentType?.MediaType);
                Assert.Equal("image/webp", medium.Content.Headers.ContentType?.MediaType);
                Assert.Equal("image/webp", large.Content.Headers.ContentType?.MediaType);
                await using var context = _database.CreateContext();
                var stored = await context.Photos.SingleAsync(row => row.Id == id, Cancellation);
                Assert.Equal(PhotoLimits.MAX_BYTES, stored.OriginalBytes);
                Assert.Equal((8000, 6000), (stored.Width, stored.Height));
                return;
            }

            await Task.Delay(TimeSpan.FromMilliseconds(100), Cancellation);
        }

        Assert.Fail("All renditions should be served within one minute of the upload.");
    }

    private static async Task AssertHealthyAsync(HttpClient client)
    {
        using var response = await client.GetAsync(HealthEndpointExtensions.READY_PATH, Cancellation);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("healthy", await response.Content.ReadAsStringAsync(Cancellation), StringComparison.Ordinal);
    }

    private ApiFactory CreateFactory()
    {
        var factory = new ApiFactory(_database.ConnectionString) { RunPhotoWorker = true };
        factory.UseKestrel(port: 0);
        return factory;
    }

    private sealed class PausedContent : HttpContent
    {
        private readonly HttpContent _body;
        private readonly Task _release;

        public PausedContent(HttpContent body, Task release)
        {
            _body = body;
            _release = release;
            Headers.ContentType = body.Headers.ContentType;
        }

        protected override async Task SerializeToStreamAsync(Stream stream, TransportContext? context)
        {
            var content = await _body.ReadAsByteArrayAsync();
            var half = content.Length / 2;
            await stream.WriteAsync(content.AsMemory(0, half));
            await stream.FlushAsync();
            await _release;
            await stream.WriteAsync(content.AsMemory(half));
        }

        protected override bool TryComputeLength(out long length)
        {
            length = _body.Headers.ContentLength!.Value;
            return true;
        }

        protected override void Dispose(bool disposing)
        {
            _body.Dispose();
            base.Dispose(disposing);
        }
    }
}
