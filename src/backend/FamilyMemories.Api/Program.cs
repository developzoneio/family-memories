using FamilyMemories.Api.Diagnostics;
using FamilyMemories.Api.Health;
using FamilyMemories.Infrastructure;

var builder = WebApplication.CreateBuilder(args);

// Every log entry written during a request carries the W3C trace ID as its correlation ID (Backend Design LOG-01);
// the console shows it because appsettings.json enables scopes
builder.Logging.Configure(options => options.ActivityTrackingOptions =
    ActivityTrackingOptions.TraceId | ActivityTrackingOptions.SpanId | ActivityTrackingOptions.ParentId);

builder.Services.AddInfrastructure();
builder.Services.AddHealthEndpoints();

// Errors are RFC 9457 Problem Details; unknown exceptions become HTTP 500 without details (API-05, ERR-02)
builder.Services.AddProblemDetails();

var app = builder.Build();

// Identifies the deployed version (SPEC-002 FR-203)
app.Logger.LogInformation(
    "Starting the API. Commit={Commit}",
    new BuildVersion(typeof(Program).Assembly).Commit);

// The single exception handler. It wraps everything after it, so it also takes precedence over the developer
// exception page in Development and no exception detail ever reaches a response.
app.UseExceptionHandler();

app.MapHealthEndpoints();

app.Run();

// Exposes the entry point to WebApplicationFactory in the integration tests
public partial class Program
{
}
