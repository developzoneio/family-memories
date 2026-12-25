using System.IO.Compression;
using System.Net;
using System.Text;
using FamilyMemories.IntegrationTests.Infrastructure;

namespace FamilyMemories.IntegrationTests.Frontend;

/// <summary>
/// In production the API serves the built frontend from its own address (SPEC-003 FR-307, FR-308; plan DEP-01).
/// </summary>
public sealed class FrontendTests : IDisposable
{
    private const string CONNECTION_STRING =
        "Host=127.0.0.1;Port=1;Database=family_memories;Username=test;Password=test";

    private const string INDEX = "<html>the app</html>";
    private const string SCRIPT = "console.log('asset')";
    private const string VERSION = """{"commit":"abc"}""";

    private const string NEVER_CACHED = "no-cache";
    private const string CACHED_FOR_LONG = "public, max-age=31536000, immutable";

    private readonly TemporaryFolder _webRoot = new();

    public FrontendTests()
    {
        _webRoot.Write("index.html", INDEX);
        _webRoot.Write("version.json", VERSION);
        _webRoot.Write("assets/app-1a2b.js", SCRIPT);
    }

    public void Dispose()
    {
        _webRoot.Dispose();
    }

    [Theory]
    [InlineData("/", "text/html", INDEX, NEVER_CACHED)]
    [InlineData("/index.html", "text/html", INDEX, NEVER_CACHED)]
    [InlineData("/albums/42", "text/html", INDEX, NEVER_CACHED)]
    [InlineData("/assets/unknown", "text/html", INDEX, NEVER_CACHED)]
    [InlineData("/version.json", "application/json", VERSION, NEVER_CACHED)]
    [InlineData("/assets/app-1a2b.js", "text/javascript", SCRIPT, CACHED_FOR_LONG)]
    public async Task Get_PageOrFile_ReturnsItWithItsCachePolicy(
        string path, string mediaType, string body, string cacheControl)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        using var factory = new ApiFactory(CONNECTION_STRING) { WebRoot = _webRoot.FolderPath };
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(path, cancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(mediaType, response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(body, await response.Content.ReadAsStringAsync(cancellationToken));
        Assert.Equal(cacheControl, Assert.Single(response.Headers.GetValues("Cache-Control")));
    }

    [Theory]
    [InlineData("br")]
    [InlineData("gzip")]
    public async Task Get_AssetForBrowserThatAcceptsCompression_ReturnsItCompressed(string encoding)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        using var factory = new ApiFactory(CONNECTION_STRING) { WebRoot = _webRoot.FolderPath };
        using var client = factory.CreateClient();

        using var response = await GetAsync(client, "/assets/app-1a2b.js", encoding, cancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(encoding, Assert.Single(response.Content.Headers.ContentEncoding));
        Assert.Equal("text/javascript", response.Content.Headers.ContentType?.MediaType);
        Assert.Contains("Accept-Encoding", response.Headers.Vary);
        Assert.Equal(CACHED_FOR_LONG, Assert.Single(response.Headers.GetValues("Cache-Control")));
        await using var body = await response.Content.ReadAsStreamAsync(cancellationToken);
        await using Stream content = encoding == "br"
            ? new BrotliStream(body, CompressionMode.Decompress)
            : new GZipStream(body, CompressionMode.Decompress);
        using var reader = new StreamReader(content, Encoding.UTF8);
        Assert.Equal(SCRIPT, await reader.ReadToEndAsync(cancellationToken));
    }

    // A compressed answer can give away private content by its size, so nothing outside the assets is compressed
    [Theory]
    [InlineData("/")]
    [InlineData("/version.json")]
    [InlineData("/api/health/live")]
    [InlineData("/api/access/me")]
    public async Task Get_AnythingElse_IsNeverCompressed(string path)
    {
        using var factory = new ApiFactory(CONNECTION_STRING) { WebRoot = _webRoot.FolderPath };
        using var client = factory.CreateClient();

        using var response = await GetAsync(client, path, "br, gzip", TestContext.Current.CancellationToken);

        Assert.Empty(response.Content.Headers.ContentEncoding);
    }

    [Theory]
    [InlineData("/api")]
    [InlineData("/api/unknown")]
    [InlineData("/api/health/unknown")]
    [InlineData("/assets/missing.js")]
    public async Task Get_UnknownApiAddressOrMissingFile_Returns404(string path)
    {
        using var factory = new ApiFactory(CONNECTION_STRING) { WebRoot = _webRoot.FolderPath };
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(path, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Get_HealthWithFrontend_StillAnswersHealth()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        using var factory = new ApiFactory(CONNECTION_STRING) { WebRoot = _webRoot.FolderPath };
        using var client = factory.CreateClient();

        Assert.Equal("""{"status":"healthy"}""", await client.GetStringAsync("/api/health/live", cancellationToken));
    }

    [Fact]
    public async Task Get_PageWithoutBuiltFrontend_Returns404()
    {
        using var factory = new ApiFactory(CONNECTION_STRING);
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    private static async Task<HttpResponseMessage> GetAsync(
        HttpClient client, string path, string acceptEncoding, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        request.Headers.Add("Accept-Encoding", acceptEncoding);
        return await client.SendAsync(request, cancellationToken);
    }
}
