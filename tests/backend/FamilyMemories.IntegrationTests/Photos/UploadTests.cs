using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using FamilyMemories.Domain.Photos;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// Storing a photo, or refusing it without a trace (SPEC-005 AT-501, AT-502, AT-504, AT-514, AT-515; plan §5).
/// </summary>
public sealed class UploadTests : IClassFixture<MigratedDatabase>, IDisposable
{
    private const int MAX_BYTES = 26_214_400;

    private const string MISSING = "photo_missing";
    private const string TOO_LARGE = "photo_too_large";
    private const string UNSUPPORTED = "photo_format_unsupported";
    private const string UNREADABLE = "photo_unreadable";

    private readonly TestPhotos _photos = TestPhotos.Instance;
    private readonly MigratedDatabase _database;
    private readonly ApiFactory _factory;
    private readonly Uploads _uploads;

    public UploadTests(MigratedDatabase database)
    {
        _database = database;
        _factory = new ApiFactory(database.ConnectionString) { PasswordHasher = new FakePasswordHasher() };
        _uploads = new Uploads(_factory, new People(database, TimeProvider.System));
    }

    public void Dispose()
    {
        _factory.Dispose();
    }

    [Theory]
    [InlineData(PhotoFormat.Jpeg, "jpg")]
    [InlineData(PhotoFormat.Png, "png")]
    [InlineData(PhotoFormat.Heic, "heic")]
    public async Task Upload_EachFormat_IsStoredByteForByte(PhotoFormat format, string extension)
    {
        var content = format switch
        {
            PhotoFormat.Jpeg => _photos.CreateJpeg(),
            PhotoFormat.Png => _photos.CreatePng(),
            _ => _photos.Heic,
        };
        var (personId, device) = await _uploads.EnterAsync();
        using var _ = device;

        using var response = await _uploads.SendAsync(device, content);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var answer = await _uploads.ReadAsync(response);
        Assert.Equal("Processing", answer.GetProperty("state").GetString());
        var stored = await GetAsync(answer.GetProperty("id").GetGuid());
        Assert.Equal(personId, stored.UploaderId);
        Assert.Equal(format, stored.OriginalFormat);
        Assert.Equal(content.Length, stored.OriginalBytes);
        Assert.Equal(SHA256.HashData(content), stored.OriginalSha256);
        var file = Assert.Single(_uploads.FindFiles("originals"));
        Assert.Equal(
            Path.Combine(
                _factory.PhotoFolder, "originals", $"{stored.CreatedAt:yyyy}", $"{stored.CreatedAt:MM}",
                $"{stored.Id}.{extension}"),
            file);
        Assert.Equal(content, await File.ReadAllBytesAsync(file, TestContext.Current.CancellationToken));
        Assert.Empty(_uploads.FindFiles("incoming"));
    }

    [Fact]
    public async Task Upload_ByTheAdmin_IsStored()
    {
        var admin = new AdminAccount(_factory);
        await admin.SetAsync();
        using var device = await admin.SignInAsync();

        await _uploads.StoreAsync(device, _photos.CreateJpeg());

        Assert.Single(_uploads.FindFiles("originals"));
    }

    [Fact]
    public async Task Upload_WithoutSession_IsRefused()
    {
        using var device = new Device(_factory);

        using var response = await _uploads.SendAsync(device, _photos.CreateJpeg());

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        AssertNothingStored();
    }

    [Fact]
    public async Task Upload_OfExactlyTheLimit_IsStored()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;

        await _uploads.StoreAsync(device, _photos.CreateJpegOfLength(MAX_BYTES));

        Assert.Equal(MAX_BYTES, new FileInfo(Assert.Single(_uploads.FindFiles("originals"))).Length);
    }

    [Fact]
    public async Task Upload_OneByteOverTheLimit_IsRefused()
    {
        await AssertRefusedAsync(
            _photos.CreateJpegOfLength(MAX_BYTES + 1), HttpStatusCode.RequestEntityTooLarge, TOO_LARGE);
    }

    [Theory]
    [InlineData("")]
    [InlineData("This is a text with the name of a photo")]
    [InlineData("GIF89a and then something more to read")]
    public async Task Upload_ThatIsNoSupportedPhoto_IsRefused(string content)
    {
        await AssertRefusedAsync(
            System.Text.Encoding.ASCII.GetBytes(content), HttpStatusCode.UnsupportedMediaType, UNSUPPORTED);
    }

    [Fact]
    public async Task Upload_ThatCannotBeReadOrIsTooLargeInPixels_IsRefused()
    {
        byte[][] photos =
        [
            _photos.CreateJpeg()[..20],
            _photos.CreatePng()[..20],
            _photos.Heic[..64],
            _photos.CreateJpegClaiming(20_001, 10),
            _photos.CreateJpegClaiming(10, 20_001),
            _photos.CreatePngClaiming(10_001, 10_000),
            _photos.CreatePngClaiming(100_000, 100_000),
        ];
        foreach (var photo in photos)
        {
            await AssertRefusedAsync(photo, HttpStatusCode.UnprocessableEntity, UNREADABLE);
        }
    }

    [Fact]
    public async Task Upload_WithOversizedMetadata_IsRefused()
    {
        await AssertRefusedAsync(
            _photos.CreatePngWith(("zTXt", _photos.Compress("key\0\0", 9 * 1024 * 1024))),
            HttpStatusCode.UnprocessableEntity,
            UNREADABLE);
    }

    [Fact]
    public async Task Upload_OfExactlyTheLargestSize_IsStored()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;

        await _uploads.StoreAsync(device, _photos.CreatePngClaiming(10_000, 10_000));
        await _uploads.StoreAsync(device, _photos.CreateJpegClaiming(20_000, 5_000));

        Assert.Equal(2, _uploads.FindFiles("originals").Length);
    }

    [Fact]
    public async Task Upload_ThatIsNotOnePhotoInTheForm_IsRefused()
    {
        var jpeg = _photos.CreateJpeg();
        using var noForm = JsonContent.Create(new { photo = "x" });
        using var empty = new MultipartFormDataContent();
        using var otherField = _uploads.CreateForm(jpeg, field: "other");
        using var text = new MultipartFormDataContent { { new StringContent("x"), Uploads.FIELD } };
        using var two = _uploads.CreateForm(jpeg);
        _uploads.Add(two, jpeg, Uploads.FIELD, "second.jpg");
        using var cutOff = new ByteArrayContent(
            (await _uploads.CreateForm(jpeg).ReadAsByteArrayAsync(TestContext.Current.CancellationToken))[..^60]);
        cutOff.Headers.ContentType = _uploads.CreateForm(jpeg).Headers.ContentType;
        foreach (var content in new HttpContent[] { noForm, empty, otherField, text, two, cutOff })
        {
            var (_, device) = await _uploads.EnterAsync();
            using var _ = device;
            using var response = await device.SendAsync(HttpMethod.Post, Uploads.PATH, content);

            await _uploads.AssertRefusedAsync(response, HttpStatusCode.BadRequest, MISSING);
            AssertNothingStored();
        }
    }

    [Theory]
    [InlineData(70, HttpStatusCode.Created)]
    [InlineData(71, HttpStatusCode.BadRequest)]
    [InlineData(5000, HttpStatusCode.BadRequest)]
    public async Task Upload_WithAFormBoundary_IsStoredOnlyUpToItsLongestLength(int length, HttpStatusCode status)
    {
        var boundary = new string('b', length);
        using var body = new MemoryStream();
        body.Write(System.Text.Encoding.ASCII.GetBytes(
            $"--{boundary}\r\nContent-Disposition: form-data; name=\"{Uploads.FIELD}\"; filename=\"x.jpg\"\r\n\r\n"));
        body.Write(_photos.CreateJpeg());
        body.Write(System.Text.Encoding.ASCII.GetBytes($"\r\n--{boundary}--\r\n"));
        using var content = new ByteArrayContent(body.ToArray());
        content.Headers.TryAddWithoutValidation("Content-Type", $"multipart/form-data; boundary={boundary}");
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;

        using var response = await device.SendAsync(HttpMethod.Post, Uploads.PATH, content);

        Assert.Equal(status, response.StatusCode);
        if (status == HttpStatusCode.BadRequest)
        {
            await _uploads.AssertRefusedAsync(response, status, MISSING);
            AssertNothingStored();
        }
    }

    [Fact]
    public async Task Upload_Always_LogsNoFileName()
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;

        using var stored = await _uploads.SendAsync(device, _photos.CreateJpeg());
        using var unsupported = await _uploads.SendAsync(device, [1, 2, 3]);
        using var unreadable = await _uploads.SendAsync(device, _photos.CreateJpeg()[..20]);

        Assert.Equal(HttpStatusCode.Created, stored.StatusCode);
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, unsupported.StatusCode);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, unreadable.StatusCode);
        AssertNoFileNameInTheLog(_factory);
    }

    private static void AssertNoFileNameInTheLog(ApiFactory factory)
    {
        Assert.NotEmpty(factory.Logs.Entries);
        Assert.DoesNotContain(
            factory.Logs.Entries,
            entry => $"{entry.Message} {entry.Exception}".Contains(
                Path.GetFileNameWithoutExtension(Uploads.FILE_NAME), StringComparison.OrdinalIgnoreCase));
    }

    private async Task AssertRefusedAsync(byte[] photo, HttpStatusCode status, string code)
    {
        var (_, device) = await _uploads.EnterAsync();
        using var _ = device;

        using var response = await _uploads.SendAsync(device, photo);

        await _uploads.AssertRefusedAsync(response, status, code);
        AssertNothingStored();
    }

    private void AssertNothingStored()
    {
        Assert.Empty(_uploads.FindFiles("incoming"));
        Assert.Empty(_uploads.FindFiles("originals"));
    }

    private async Task<Photo> GetAsync(Guid id)
    {
        await using var context = _database.CreateContext();
        return await context.Photos.SingleAsync(photo => photo.Id == id, TestContext.Current.CancellationToken);
    }
}
