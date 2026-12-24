using System.Net;
using System.Security.Cryptography;
using FamilyMemories.Application.Photos;
using FamilyMemories.Domain.Photos;
using FamilyMemories.Infrastructure.Photos;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using FamilyMemories.IntegrationTests.Posts;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace FamilyMemories.IntegrationTests.Photos;

public sealed class PhotoWorkerTests(SharedDatabaseFixture shared) : IAsyncLifetime
{
    private readonly MigratedDatabase _database = new(shared);
    private readonly TestClock _clock = new();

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
    [InlineData("s")]
    // Photos from before this size existed (SPEC-005 plan DEC-513)
    [InlineData("m")]
    [InlineData("l")]
    public async Task Upload_BecomesReadyAndRestartRebuildsAMissingRendition(string missing)
    {
        using var folder = new TemporaryFolder();
        Guid id;
        string original;
        var jpeg = TestPhotos.Instance.CreateJpeg();
        using (var factory = CreateFactory(folder))
        {
            var uploads = CreateUploads(factory);
            var (_, device) = await uploads.EnterAsync();
            using var _ = device;
            id = await uploads.StoreAsync(device, jpeg);
            await WaitForAsync(uploads, id, photo => photo.State == PhotoState.Ready);
            var ready = await FindAsync(id);
            Assert.Equal((64, 48), (ready.Width, ready.Height));
            original = Assert.Single(uploads.FindFiles("originals"));
            var files = uploads.FindFiles("renditions");
            Assert.Equal(3, files.Length);
            Assert.Equal(files.Sum(file => new FileInfo(file).Length), ready.RenditionsBytes);
            Assert.Equal(SHA256.HashData(jpeg), ready.OriginalSha256);
            using var delivery = await device.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{id}/large");
            Assert.Equal(HttpStatusCode.OK, delivery.StatusCode);
            Assert.Equal("image/webp", delivery.Content.Headers.ContentType?.MediaType);
            File.Delete(Assert.Single(files, file => file.EndsWith($"-{missing}.webp", StringComparison.Ordinal)));
        }

        using var restarted = CreateFactory(folder);
        await using (var context = _database.CreateContext())
        {
            await context.Database.ExecuteSqlAsync($"UPDATE photos SET attempts = 2 WHERE id = {id}", Cancellation);
        }

        using var client = restarted.CreateClient();
        var restored = CreateUploads(restarted);
        await restored.WaitUntilAsync(
            async () => (await FindAsync(id)).State == PhotoState.Ready && restored.FindFiles("renditions").Length == 3,
            "the missing rendition was rebuilt");

        // The tries started again from zero, and this one counts
        Assert.Equal(1, (await FindAsync(id)).Attempts);
        Assert.Equal(SHA256.HashData(jpeg), SHA256.HashData(await File.ReadAllBytesAsync(original, Cancellation)));
    }

    [Fact]
    public async Task UndecodablePhoto_RetriesAtZeroOneAndTenMinutesAndCanBeRetriedByItsUploader()
    {
        using var folder = new TemporaryFolder();
        using var setup = CreateFactory(folder, runWorker: false);
        var uploads = CreateUploads(setup);
        var (_, uploader) = await uploads.EnterAsync();
        using var _ = uploader;
        var id = await uploads.StoreAsync(uploader, TestPhotos.Instance.CreateJpeg());
        var original = Assert.Single(uploads.FindFiles("originals"));
        var broken = new byte[] { 0xff, 0xd8, 0xff, 0x00 };
        await File.WriteAllBytesAsync(original, broken, Cancellation);

        var firstTry = _clock.GetUtcNow();
        using var worker = CreateFactory(folder);
        using var client = worker.CreateClient();
        // A try is counted when it starts. It has ended when the photo is no longer locked.
        await WaitForAsync(uploads, id, photo => photo.Attempts == 1 && photo.LockedUntil is null);
        Assert.Equal(firstTry.AddMinutes(1), (await FindAsync(id)).NextAttemptAt);

        // The second attempt starts late. The third is still scheduled from the first attempt.
        _clock.Advance(TimeSpan.FromMinutes(2));
        await WaitForAsync(uploads, id, photo => photo.Attempts == 2 && photo.LockedUntil is null);
        Assert.Equal(firstTry.AddMinutes(10), (await FindAsync(id)).NextAttemptAt);

        _clock.Advance(TimeSpan.FromMinutes(8));
        await WaitForAsync(uploads, id, photo => photo.State == PhotoState.Failed);
        var failed = await FindAsync(id);
        Assert.Equal(3, failed.Attempts);
        Assert.Equal("undecodable", failed.Failure);
        Assert.Null(failed.NextAttemptAt);
        Assert.Null(failed.LockedUntil);
        Assert.Empty(uploads.FindFiles("renditions"));
        Assert.Equal(broken, await File.ReadAllBytesAsync(original, Cancellation));
        Assert.Contains(worker.Logs.Entries, entry =>
            entry.Message.Contains($"PhotoId={id}", StringComparison.Ordinal)
            && entry.Message.Contains("Code=undecodable", StringComparison.Ordinal));
        Assert.DoesNotContain(worker.Logs.Entries,
            entry => $"{entry.Message} {entry.Exception}".Contains(original, StringComparison.Ordinal));

        using var retrying = new Device(worker) { Token = uploader.Token };
        using var retry = await retrying.SendAsync(HttpMethod.Post, $"{Uploads.PATH}/{id}/retry");
        Assert.Equal(HttpStatusCode.NoContent, retry.StatusCode);
        await WaitForAsync(uploads, id, photo => photo.Attempts == 1 && photo.LockedUntil is null);
        Assert.Equal(firstTry.AddMinutes(11), (await FindAsync(id)).NextAttemptAt);
    }

    [Fact]
    public async Task Worker_TakesAnAbandonedLeaseAfterItExpires()
    {
        using var folder = new TemporaryFolder();
        using var setup = CreateFactory(folder, runWorker: false);
        var uploads = CreateUploads(setup);
        var (_, device) = await uploads.EnterAsync();
        using var _ = device;
        var abandoned = await uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        var available = await uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        var expires = _clock.GetUtcNow().AddMinutes(5);
        await using (var context = _database.CreateContext())
        {
            await context.Database.ExecuteSqlAsync(
                $"UPDATE photos SET locked_until = {expires} WHERE id = {abandoned}", Cancellation);
        }

        using var worker = CreateFactory(folder);
        using var client = worker.CreateClient();
        await WaitForAsync(uploads, available, photo => photo.State == PhotoState.Ready);
        Assert.Equal(expires, (await FindAsync(abandoned)).LockedUntil);

        _clock.Advance(TimeSpan.FromMinutes(5));
        await WaitForAsync(uploads, abandoned, photo => photo.State == PhotoState.Ready);
    }

    [Fact]
    public async Task TwoHosts_SkipAPhotoAnotherHostIsRenderingEvenIfItsLeaseHasExpired()
    {
        using var folder = new TemporaryFolder();
        using var renderer = new PausingRenderer();
        using var first = CreateFactory(folder, renderer: renderer);
        var uploads = CreateUploads(first);
        var (_, device) = await uploads.EnterAsync();
        using var _ = device;
        var held = await uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        try
        {
            await renderer.Started.Task.WaitAsync(TimeSpan.FromSeconds(10), Cancellation);
            _clock.Advance(TimeSpan.FromMinutes(6));
            using var second = CreateFactory(folder);
            var otherUploads = CreateUploads(second);
            var (_, other) = await otherUploads.EnterAsync();
            using var __ = other;
            var available = await otherUploads.StoreAsync(other, TestPhotos.Instance.CreateJpeg());
            await WaitForAsync(uploads, available, photo => photo.State == PhotoState.Ready);
            Assert.Equal(PhotoState.Processing, (await FindAsync(held)).State);
            Assert.Equal(1, renderer.Calls);
        }
        finally
        {
            renderer.Release();
        }

        await WaitForAsync(uploads, held, photo => photo.State == PhotoState.Ready);
    }

    [Fact]
    public async Task InterruptedTries_AreCountedAndEndAsFailed()
    {
        using var folder = new TemporaryFolder();
        var renderer = new InterruptedRenderer();
        using var factory = CreateFactory(folder, renderer: renderer);
        var uploads = CreateUploads(factory);
        var (_, device) = await uploads.EnterAsync();
        using var _ = device;

        var id = await uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        for (var attempt = 1; attempt <= 3; attempt++)
        {
            await uploads.WaitUntilAsync(() => Task.FromResult(renderer.Calls == attempt), $"try {attempt} started");
            var tried = await FindAsync(id);
            Assert.Equal((PhotoState.Processing, attempt), (tried.State, tried.Attempts));
            _clock.Advance(TimeSpan.FromMinutes(10));
        }

        await WaitForAsync(uploads, id, photo => photo.State == PhotoState.Failed);
        var failed = await FindAsync(id);
        Assert.Equal("interrupted", failed.Failure);
        Assert.Null(failed.NextAttemptAt);
        Assert.Null(failed.LockedUntil);
        Assert.Equal(3, renderer.Calls);
        Assert.DoesNotContain(factory.Logs.Entries, entry =>
            $"{entry.Message} {entry.Exception}".Contains(InterruptedRenderer.SECRET, StringComparison.Ordinal));

        using var retry = await device.SendAsync(HttpMethod.Post, $"{Uploads.PATH}/{id}/retry");
        Assert.Equal(HttpStatusCode.NoContent, retry.StatusCode);
        await uploads.WaitUntilAsync(() => Task.FromResult(renderer.Calls == 4), "the uploader's try started");
    }

    [Fact]
    public async Task LastTry_StillRendering_IsLeftAloneByAnotherHost()
    {
        using var folder = new TemporaryFolder();
        using var renderer = new PausingRenderer();
        using var setup = CreateFactory(folder, runWorker: false);
        var uploads = CreateUploads(setup);
        var (_, device) = await uploads.EnterAsync();
        using var _ = device;
        var id = await uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        await using (var context = _database.CreateContext())
        {
            await context.Database.ExecuteSqlAsync($"UPDATE photos SET attempts = 2 WHERE id = {id}", Cancellation);
        }

        using var first = CreateFactory(folder, renderer: renderer);
        using var firstClient = first.CreateClient();
        try
        {
            await renderer.Started.Task.WaitAsync(TimeSpan.FromSeconds(10), Cancellation);
            _clock.Advance(TimeSpan.FromMinutes(6));
            using var second = CreateFactory(folder);
            var otherUploads = CreateUploads(second);
            var (_, other) = await otherUploads.EnterAsync();
            using var __ = other;
            var available = await otherUploads.StoreAsync(other, TestPhotos.Instance.CreateJpeg());
            await WaitForAsync(uploads, available, photo => photo.State == PhotoState.Ready);
            Assert.Equal(PhotoState.Processing, (await FindAsync(id)).State);
        }
        finally
        {
            renderer.Release();
        }

        await WaitForAsync(uploads, id, photo => photo.State == PhotoState.Ready);
    }

    [Fact]
    public async Task Shutdown_KeepsThePhotoThatIsBeingRendered()
    {
        using var folder = new TemporaryFolder();
        using var renderer = new PausingRenderer();
        var factory = CreateFactory(folder, renderer: renderer);
        var uploads = CreateUploads(factory);
        var (_, device) = await uploads.EnterAsync();
        using var _ = device;
        var id = await uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        await renderer.Started.Task.WaitAsync(TimeSpan.FromSeconds(10), Cancellation);
        var stopping = factory.Services.GetRequiredService<IHostApplicationLifetime>().ApplicationStopping;

        var stopped = Task.Run(factory.Dispose, Cancellation);
        try
        {
            await uploads.WaitUntilAsync(
                () => Task.FromResult(stopping.IsCancellationRequested), "the host is stopping");
        }
        finally
        {
            renderer.Release();
        }

        await stopped;
        var photo = await FindAsync(id);
        Assert.Equal((PhotoState.Ready, 1), (photo.State, photo.Attempts));
    }

    [Fact]
    public async Task Post_PhotoThatIsBeingRendered_DoesNotWaitForIt()
    {
        using var folder = new TemporaryFolder();
        using var renderer = new PausingRenderer();
        using var factory = CreateFactory(folder, renderer: renderer);
        var uploads = CreateUploads(factory);
        var (_, device) = await uploads.EnterAsync();
        using var _ = device;
        var id = await uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        try
        {
            await renderer.Started.Task.WaitAsync(TimeSpan.FromSeconds(10), Cancellation);

            // Fails when it has to wait for the worker (SPEC-007 plan DEC-702)
            await new TestPosts(_database, _clock).AddAsync(id);

            Assert.Equal(PhotoState.Processing, (await FindAsync(id)).State);
        }
        finally
        {
            renderer.Release();
        }

        await WaitForAsync(uploads, id, photo => photo.State == PhotoState.Ready);
        await using var context = _database.CreateContext();
        Assert.True(await context.PostPhotos.AnyAsync(link => link.PhotoId == id, Cancellation));
    }

    [Fact]
    public async Task Delete_PhotoThatIsBeingRendered_WaitsForItAndLeavesNoFile()
    {
        using var folder = new TemporaryFolder();
        using var renderer = new PausingRenderer();
        using var factory = CreateFactory(folder, renderer: renderer);
        var uploads = CreateUploads(factory);
        var (_, device) = await uploads.EnterAsync();
        using var _ = device;
        var id = await uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        Task<HttpResponseMessage> deletion;
        try
        {
            await renderer.Started.Task.WaitAsync(TimeSpan.FromSeconds(10), Cancellation);
            deletion = device.SendAsync(HttpMethod.Delete, $"{Uploads.PATH}/{id}");
            await uploads.WaitUntilAsync(IsWaitingForALockAsync, "the deletion waits for the worker");
            Assert.False(deletion.IsCompleted);
        }
        finally
        {
            renderer.Release();
        }

        using var response = await deletion;
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        await using var context = _database.CreateContext();
        Assert.False(await context.Photos.AnyAsync(photo => photo.Id == id, Cancellation));
        Assert.Empty(uploads.FindFiles("originals"));
        Assert.Empty(uploads.FindFiles("renditions"));
    }

    private ApiFactory CreateFactory(TemporaryFolder folder, bool runWorker = true, IPhotoRenderer? renderer = null)
    {
        return new ApiFactory(_database.ConnectionString)
        {
            PhotoFolder = folder.FolderPath,
            Clock = _clock,
            PasswordHasher = new FakePasswordHasher(),
            RunPhotoWorker = runWorker,
            PhotoRenderer = renderer,
        };
    }

    private Uploads CreateUploads(ApiFactory factory)
    {
        return new Uploads(factory, new People(_database, _clock));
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

    private async Task<Photo> FindAsync(Guid id)
    {
        await using var context = _database.CreateContext();
        return await context.Photos.SingleAsync(photo => photo.Id == id, Cancellation);
    }

    private Task WaitForAsync(Uploads uploads, Guid id, Func<Photo, bool> condition)
    {
        return uploads.WaitUntilAsync(async () => condition(await FindAsync(id)), $"photo {id} to change state");
    }

    /// <summary>
    /// Leaves a photo as a process that ends while rendering would: claimed, and with no result.
    /// </summary>
    private sealed class InterruptedRenderer : IPhotoRenderer
    {
        public const string SECRET = "the text of the error";

        private readonly MagickPhotoRenderer _inner = new();
        private int _calls;

        public int Calls => Volatile.Read(ref _calls);

        public (long Width, long Height) ReadSize(string filePath, PhotoFormat format)
        {
            return _inner.ReadSize(filePath, format);
        }

        public RenderedPhoto Render(string filePath, PhotoFormat format)
        {
            Interlocked.Increment(ref _calls);
            throw new InvalidOperationException(SECRET);
        }
    }

    private sealed class PausingRenderer : IPhotoRenderer, IDisposable
    {
        private readonly MagickPhotoRenderer _inner = new();
        private readonly ManualResetEventSlim _release = new();
        private int _calls;

        public int Calls => Volatile.Read(ref _calls);

        public TaskCompletionSource Started { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public (long Width, long Height) ReadSize(string filePath, PhotoFormat format)
        {
            return _inner.ReadSize(filePath, format);
        }

        public RenderedPhoto Render(string filePath, PhotoFormat format)
        {
            if (Interlocked.Increment(ref _calls) == 1)
            {
                Started.SetResult();
                Assert.True(_release.Wait(TimeSpan.FromSeconds(30)));
            }

            return _inner.Render(filePath, format);
        }

        public void Release()
        {
            _release.Set();
        }

        public void Dispose()
        {
            _release.Dispose();
        }
    }
}
