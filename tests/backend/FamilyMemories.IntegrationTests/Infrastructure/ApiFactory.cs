using FamilyMemories.Api.Access;
using FamilyMemories.Api.Photos;
using FamilyMemories.Application.Access;
using FamilyMemories.Application.Photos;
using FamilyMemories.Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// Hosts the API in memory with the database connection string passed through configuration (Backend Design CFG-01).
/// </summary>
public sealed class ApiFactory : WebApplicationFactory<Program>
{
    public const string CONNECTION_STRING_KEY = "ConnectionStrings:Database";
    public const string PHOTO_FOLDER_KEY = "Photos:Folder";

    private const string SECRETS_DIRECTORY_KEY = "SecretsDirectory";
    private const string TEST_ENVIRONMENT = "Testing";

    private readonly string? _connectionString;
    private readonly TemporaryFolder _photos = new();

    /// <param name="connectionString">The connection string to use, or <c>null</c> to leave it unset.</param>
    public ApiFactory(string? connectionString)
    {
        _connectionString = connectionString;
        PhotoFolder = _photos.FolderPath;
    }

    /// <summary>
    /// The folder of the photos: one of its own for every factory, unless a test sets another. Empty leaves it unset.
    /// </summary>
    public string PhotoFolder { get; init; }

    /// <summary>
    /// The folder of the built frontend, or <c>null</c> for an API without one, as in development.
    /// </summary>
    public string? WebRoot { get; init; }

    /// <summary>
    /// The folder of secret files, or <c>null</c> to leave it unset.
    /// </summary>
    public string? SecretsDirectory { get; init; }

    /// <summary>
    /// The clock of the API, or <c>null</c> for the real time.
    /// </summary>
    public TimeProvider? Clock { get; init; }

    /// <summary>
    /// How long attempts to get in are counted, or <c>null</c> for the real time.
    /// </summary>
    public TimeSpan? AttemptWindow { get; init; }

    /// <summary>
    /// How passwords are hashed, or <c>null</c> for the real way.
    /// </summary>
    public IPasswordHasher? PasswordHasher { get; init; }

    public bool RunPhotoWorker { get; init; }

    public IPhotoRenderer? PhotoRenderer { get; init; }

    /// <summary>
    /// The disk whose free space the API sees, or <c>null</c> for the real disk of <see cref="PhotoFolder"/>.
    /// </summary>
    public IPhotoDisk? PhotoDisk { get; init; }

    /// <summary>
    /// Counts the API's SQL commands, or <c>null</c> to count nothing.
    /// </summary>
    public QueryCounter? Queries { get; init; }

    /// <summary>
    /// Every log entry the API wrote, in addition to its normal logging.
    /// </summary>
    public LogCaptureProvider Logs { get; } = new();

    /// <summary>
    /// Every route of the API. One that answers every method is listed with GET.
    /// </summary>
    public IReadOnlyList<(HttpMethod Method, string Address)> FindRoutes()
    {
        return Services.GetServices<EndpointDataSource>()
            .SelectMany(source => source.Endpoints)
            .OfType<RouteEndpoint>()
            .SelectMany(endpoint =>
                (endpoint.Metadata.GetMetadata<IHttpMethodMetadata>()?.HttpMethods is { Count: > 0 } methods
                    ? methods.Select(method => HttpMethod.Parse(method))
                    : [HttpMethod.Get])
                .Select(method => (method, endpoint.RoutePattern.RawText!)))
            .Distinct()
            .ToList();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        // A dedicated environment keeps developer user secrets and appsettings.Development.json out of the tests
        builder.UseEnvironment(TEST_ENVIRONMENT);

        // An explicit empty value also hides a connection string set in the developer's shell environment
        builder.UseSetting(CONNECTION_STRING_KEY, _connectionString ?? string.Empty);
        builder.UseSetting(PHOTO_FOLDER_KEY, PhotoFolder);

        if (WebRoot is not null)
        {
            builder.UseWebRoot(WebRoot);
        }

        if (SecretsDirectory is not null)
        {
            builder.UseSetting(SECRETS_DIRECTORY_KEY, SecretsDirectory);
        }

        builder.ConfigureTestServices(services =>
        {
            if (Clock is not null)
            {
                services.AddSingleton(Clock);
            }

            if (AttemptWindow is not null)
            {
                services.AddSingleton(new AttemptLimits { Window = AttemptWindow.Value });
            }

            if (PasswordHasher is not null)
            {
                services.AddSingleton(PasswordHasher);
            }

            if (PhotoRenderer is not null)
            {
                services.AddSingleton(PhotoRenderer);
            }

            if (PhotoDisk is not null)
            {
                services.AddSingleton(PhotoDisk);
            }

            if (Queries is not null)
            {
                services.ConfigureDbContext<FamilyMemoriesDbContext>(options => options.AddInterceptors(Queries));
            }

            if (RunPhotoWorker == false)
            {
                var worker = services.Single(service => service.ServiceType == typeof(IHostedService)
                    && service.ImplementationType == typeof(PhotoRenditionWorker));
                services.Remove(worker);
            }
        });

        builder.ConfigureLogging(logging => logging.AddProvider(Logs));
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing == true)
        {
            _photos.Dispose();
        }
    }
}
