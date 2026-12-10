using System.Net;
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
}
