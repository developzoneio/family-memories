using System.Threading.RateLimiting;
using FamilyMemories.Application.Access;
using FamilyMemories.Domain.Access;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.RateLimiting;

namespace FamilyMemories.Api.Access;

/// <summary>
/// Registers who may use the app (SPEC-004). A static class only because C# requires one for extension methods
/// (Backend Design CON-05).
/// </summary>
public static class AccessServiceCollectionExtensions
{
    /// <summary>
    /// Only the Admin may (FR-414).
    /// </summary>
    public const string ADMIN_POLICY = "admin";

    private const string CLIENT_ADDRESS_HEADER = "CF-Connecting-IP";
    private const string UNKNOWN_ADDRESS = "unknown";

    // Never the same as an address, which is not empty
    private const string EVERYONE = "";

    private const int WINDOW_SEGMENTS = 6;

    public static IServiceCollection AddAccess(this IServiceCollection services)
    {
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<SecretGenerator>();
        services.AddSingleton<SessionCookie>();
        services.AddScoped<SessionService>();
        services.AddScoped<LinkService>();
        services.AddScoped<AdminService>();
        services.AddScoped<PeopleService>();
        services.AddSingleton<ITerminal, ConsoleTerminal>();
        services.AddScoped<SetAdminCommand>();
        AddSessions(services);
        AddAttemptLimits(services);
        return services;
    }

    private static void AddSessions(IServiceCollection services)
    {
        // The core only: AddAuthentication would also create encryption keys, which these sessions do not use
        services.AddAuthenticationCore(options => options.DefaultScheme = SessionAuthenticationHandler.SCHEME);
        services.AddWebEncoders();
        new AuthenticationBuilder(services)
            .AddScheme<AuthenticationSchemeOptions, SessionAuthenticationHandler>(
                SessionAuthenticationHandler.SCHEME, configureOptions: null);

        // Every route requires a session unless it is marked open (FR-412). An address without a route has nothing to
        // protect, so it stays "not found".
        services.AddAuthorizationBuilder()
            .SetFallbackPolicy(new AuthorizationPolicyBuilder(SessionAuthenticationHandler.SCHEME)
                .RequireAssertion(context => context.User.Identity?.IsAuthenticated == true
                    || (context.Resource is HttpContext httpContext && httpContext.GetEndpoint() is null))
                .Build())
            .AddPolicy(ADMIN_POLICY, new AuthorizationPolicyBuilder(SessionAuthenticationHandler.SCHEME)
                .RequireRole(nameof(MemberRole.Admin))
                .Build());
    }

    private static void AddAttemptLimits(IServiceCollection services)
    {
        services.AddSingleton(new AttemptLimits());
        services.AddRateLimiter(options => options.RejectionStatusCode = StatusCodes.Status429TooManyRequests);
        services.AddOptions<RateLimiterOptions>().Configure<AttemptLimits>((options, limits) =>
        {
            options.AddPolicy(AttemptLimits.LINK_POLICY, context =>
                CreateLimit(GetClientAddress(context), AttemptLimits.LINK_ATTEMPTS, limits));

            // A route can have one policy only. The Admin's second limit, per address, is therefore the global one,
            // which is also the one counted first: an address that is refused must not use up the limit for all.
            options.AddPolicy(AttemptLimits.ADMIN_POLICY, _ =>
                CreateLimit(EVERYONE, AttemptLimits.ADMIN_ATTEMPTS_IN_TOTAL, limits));
            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context =>
                IsAdminSignIn(context) == true
                    ? CreateLimit(GetClientAddress(context), AttemptLimits.ADMIN_ATTEMPTS, limits)
                    : RateLimitPartition.GetNoLimiter(EVERYONE));
        });
    }

    private static RateLimitPartition<string> CreateLimit(string partition, int attempts, AttemptLimits limits)
    {
        return RateLimitPartition.GetSlidingWindowLimiter(
            partition,
            _ => new SlidingWindowRateLimiterOptions
            {
                PermitLimit = attempts,
                Window = limits.Window,
                SegmentsPerWindow = WINDOW_SEGMENTS,
            });
    }

    private static bool IsAdminSignIn(HttpContext context)
    {
        var limit = context.GetEndpoint()?.Metadata.GetMetadata<EnableRateLimitingAttribute>();
        return limit?.PolicyName == AttemptLimits.ADMIN_POLICY;
    }

    private static string GetClientAddress(HttpContext context)
    {
        // Trustworthy because only the Cloudflare tunnel can reach the app (plan DEC-404). Never logged or stored.
        var address = context.Request.Headers[CLIENT_ADDRESS_HEADER].ToString();
        return string.IsNullOrEmpty(address) == false
            ? address
            : context.Connection.RemoteIpAddress?.ToString() ?? UNKNOWN_ADDRESS;
    }
}
