using FamilyMemories.Api.Access;
using FamilyMemories.Api.Diagnostics;
using FamilyMemories.Api.Errors;
using FamilyMemories.Api.Frontend;
using FamilyMemories.Api.Health;
using FamilyMemories.Api.Photos;
using FamilyMemories.Api.Posts;
using FamilyMemories.Api.Security;
using FamilyMemories.Infrastructure;

var builder = WebApplication.CreateBuilder(args);

// Every log entry written during a request carries the W3C trace ID as its correlation ID (Backend Design LOG-01);
// the console shows it because appsettings.json enables scopes
builder.Logging.Configure(options => options.ActivityTrackingOptions =
    ActivityTrackingOptions.TraceId | ActivityTrackingOptions.SpanId | ActivityTrackingOptions.ParentId);

// Production secrets are files mounted by Docker, one per setting (SPEC-003 plan §4). They override every other source.
var secretsDirectory = builder.Configuration["SecretsDirectory"];
if (string.IsNullOrEmpty(secretsDirectory) == false)
{
    builder.Configuration.AddKeyPerFile(secretsDirectory, optional: true);
}

// Uploads have a limit of their own
builder.WebHost.ConfigureKestrel(options =>
    options.Limits.MaxRequestBodySize = SecurityExtensions.MAX_REQUEST_BYTES);

builder.Services.AddInfrastructure();
builder.Services.AddHealthEndpoints();
builder.Services.AddAccess();
builder.Services.AddPhotos();
builder.Services.AddPosts();
builder.Services.AddFrontend();

// Errors are RFC 9457 Problem Details; unknown exceptions become HTTP 500 without details (API-05, ERR-02)
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<DomainExceptionHandler>();

var isSetAdmin = args.FirstOrDefault() == SetAdminCommand.NAME;
var isCheckPhoto = args.FirstOrDefault() == CheckPhotoCommand.NAME;
if (isSetAdmin == true || isCheckPhoto == true)
{
    // The person at the keyboard sees the questions and the result only
    builder.Logging.ClearProviders();
}

var app = builder.Build();

if (isSetAdmin == true)
{
    await using var scope = app.Services.CreateAsyncScope();
    return await scope.ServiceProvider.GetRequiredService<SetAdminCommand>().RunAsync(CancellationToken.None);
}

if (isCheckPhoto == true)
{
    await using var scope = app.Services.CreateAsyncScope();
    return await scope.ServiceProvider.GetRequiredService<CheckPhotoCommand>()
        .RunAsync(args[1..], CancellationToken.None);
}

// Identifies the deployed version (SPEC-002 FR-203)
app.Logger.LogInformation(
    "Starting the API. Commit={Commit}",
    new BuildVersion(typeof(Program).Assembly).Commit);

app.UseSecurityHeaders();

// The single exception handler. It wraps everything after it, so it also takes precedence over the developer
// exception page in Development and no exception detail ever reaches a response.
app.UseExceptionHandler();

// Gives a Problem Details body to the refusals that have none
app.UseStatusCodePages();

app.UseFrontend();
app.UseChangeHeaderCheck();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapHealthEndpoints();
app.MapAccessEndpoints();
app.MapAdminEndpoints();
app.MapPhotoEndpoints();
app.MapPostEndpoints();
app.MapCommentEndpoints();
app.MapReactionEndpoints();

app.Run();
return 0;

// Exposes the entry point to WebApplicationFactory in the integration tests
public partial class Program
{
}
