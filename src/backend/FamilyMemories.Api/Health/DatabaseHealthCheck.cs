using System.Data.Common;
using FamilyMemories.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace FamilyMemories.Api.Health;

/// <summary>
/// Readiness check: can the API reach its database (SPEC-001 FR-004; Technical Design OPS-01)?
/// </summary>
/// <remarks>
/// Logs only the exception type and the PostgreSQL error code, never the exception message, which can contain the
/// host, port or database name, and never the connection string (Backend Design LOG-02, ERR-03). The description
/// is written to the logs by the health check service and never to the HTTP response (see
/// <see cref="HealthResponseWriter"/>).
/// </remarks>
public sealed class DatabaseHealthCheck : IHealthCheck
{
    private const string PROBE_QUERY = "SELECT 1";

    private const string UNREACHABLE_DESCRIPTION =
        "The database is not reachable. Check that PostgreSQL is running and that ConnectionStrings:Database "
        + "points to it.";

    private readonly ILogger<DatabaseHealthCheck> _logger;
    private readonly FamilyMemoriesDbContext _dbContext;

    public DatabaseHealthCheck(ILogger<DatabaseHealthCheck> logger, FamilyMemoriesDbContext dbContext)
    {
        _logger = logger;
        _dbContext = dbContext;
    }

    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        // A real round trip, not CanConnectAsync: CanConnectAsync swallows the exception, which would hide why the
        // check failed, and a query also detects a pooled connection that the database server has closed
        try
        {
            await _dbContext.Database.ExecuteSqlRawAsync(PROBE_QUERY, cancellationToken);
        }
        catch (DbException ex)
        {
            // SqlState is a PostgreSQL error code such as 28P01 (authentication failed) or 3D000 (no such database)
            _logger.LogWarning(
                "Database readiness check failed. ExceptionType={ExceptionType}, SqlState={SqlState}",
                ex.GetType().FullName,
                ex.SqlState);
            return HealthCheckResult.Unhealthy(UNREACHABLE_DESCRIPTION);
        }

        return HealthCheckResult.Healthy();
    }
}
