using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace FamilyMemories.Api.Health;

/// <summary>
/// Writes the minimal, constant-shape health body (plan §5): only <c>{"status":"healthy"}</c> or
/// <c>{"status":"unhealthy"}</c>, never check names, durations, exception messages or infrastructure details.
/// </summary>
public sealed class HealthResponseWriter
{
    private const string CONTENT_TYPE = "application/json";
    private const string HEALTHY_BODY = """{"status":"healthy"}""";
    private const string UNHEALTHY_BODY = """{"status":"unhealthy"}""";

    public Task WriteAsync(HttpContext context, HealthReport report)
    {
        context.Response.ContentType = CONTENT_TYPE;
        var body = report.Status == HealthStatus.Healthy ? HEALTHY_BODY : UNHEALTHY_BODY;
        return context.Response.WriteAsync(body, context.RequestAborted);
    }
}
