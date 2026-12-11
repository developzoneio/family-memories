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
    private const string CLIENT_ADDRESS_HEADER = "CF-Connecting-IP";
    private const string UNKNOWN_ADDRESS = "unknown";
    private const int WINDOW_SEGMENTS = 6;

    public static IServiceCollection AddAccess(this IServiceCollection services)
    {
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<SecretGenerator>();
        services.AddSingleton<SessionCookie>();
        services.AddScoped<SessionService>();
        services.AddScoped<LinkService>();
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
        services.AddAuthorizationBuilder().SetFallbackPolicy(
            new AuthorizationPolicyBuilder(SessionAuthenticationHandler.SCHEME)
                .RequireAssertion(context => context.User.Identity?.IsAuthenticated == true
                    || (context.Resource is HttpContext httpContext && httpContext.GetEndpoint() is null))
                .Build());
    }

    private static void AddAttemptLimits(IServiceCollection services)
    {
        services.AddSingleton(new AttemptLimits());
        services.AddRateLimiter(options => options.RejectionStatusCode = StatusCodes.Status429TooManyRequests);
        services.AddOptions<RateLimiterOptions>().Configure<AttemptLimits>((options, limits) =>
            options.AddPolicy(AttemptLimits.LINK_POLICY, context =>
                RateLimitPartition.GetSlidingWindowLimiter(
                    GetClientAddress(context),
                    _ => new SlidingWindowRateLimiterOptions
                    {
                        PermitLimit = AttemptLimits.LINK_ATTEMPTS,
                        Window = limits.Window,
                        SegmentsPerWindow = WINDOW_SEGMENTS,
                    })));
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
