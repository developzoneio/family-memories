using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace FamilyMemories.Api.Health;

/// <summary>
/// Registers and maps the two health endpoints, the only endpoints of SPEC-001 (plan §3, §5; Technical Design OPS-01).
/// A static class only because C# requires one for extension methods (Backend Design CON-05).
/// </summary>
public static class HealthEndpointExtensions
{
    public const string LIVE_PATH = "/api/health/live";
    public const string READY_PATH = "/api/health/ready";

    private const string DATABASE_CHECK_NAME = "database";
    private const string READY_TAG = "ready";

    public static IServiceCollection AddHealthEndpoints(this IServiceCollection services)
    {
        // The database check runs only for readiness; it opens a connection, so an unreachable database is a
        // readiness failure (HTTP 503) and never a startup failure (plan §6)
        services.AddHealthChecks()
            .AddCheck<DatabaseHealthCheck>(DATABASE_CHECK_NAME, tags: [READY_TAG]);
        services.AddSingleton<HealthResponseWriter>();
        return services;
    }

    public static IEndpointRouteBuilder MapHealthEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var writer = endpoints.ServiceProvider.GetRequiredService<HealthResponseWriter>();

        // Liveness runs no dependency check: it answers while the process serves HTTP
        endpoints.MapHealthChecks(LIVE_PATH, CreateOptions(writer, _ => false)).AllowAnonymous();
        endpoints.MapHealthChecks(READY_PATH, CreateOptions(writer, check => check.Tags.Contains(READY_TAG)))
            .AllowAnonymous();
        return endpoints;
    }

    private static HealthCheckOptions CreateOptions(
        HealthResponseWriter writer,
        Func<HealthCheckRegistration, bool> predicate)
    {
        return new HealthCheckOptions
        {
            Predicate = predicate,
            ResponseWriter = writer.WriteAsync,
            ResultStatusCodes =
            {
                [HealthStatus.Healthy] = StatusCodes.Status200OK,
                [HealthStatus.Degraded] = StatusCodes.Status503ServiceUnavailable,
                [HealthStatus.Unhealthy] = StatusCodes.Status503ServiceUnavailable,
            },
        };
    }
}
