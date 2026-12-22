namespace FamilyMemories.Api.Security;

/// <summary>
/// Protects the browser side of the app (SPEC-004 plan §4). A static class only because C# requires one for extension
/// methods (Backend Design CON-05).
/// </summary>
public static class SecurityExtensions
{
    /// <summary>
    /// Every request that changes something carries this header, with any value. Pages of other sites cannot add it,
    /// so they cannot act in a member's name (DEC-403).
    /// </summary>
    public const string CHANGE_HEADER = "X-Family-Memories";

    /// <summary>
    /// What a request may hold, unless its route says otherwise (SPEC-007 plan §5).
    /// </summary>
    public const int MAX_REQUEST_BYTES = 65_536;

    private const string API_PATH = "/api";

    private const string NOT_CACHED = "no-store";

    // By the browser only, for one year
    private const string CACHED = "private, max-age=31536000, immutable";

    private static readonly object _cachingKey = new();

    // Only the app's own scripts run. Styles may be inline, because the dialog components add some.
    private const string CONTENT_SECURITY_POLICY =
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; "
        + "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

    // HTTPS only, for one year. Not for subdomains, which this app does not own (security review F2, #78). Browsers
    // ignore it on plain HTTP, so local development is not affected.
    private const string STRICT_TRANSPORT_SECURITY = "max-age=31536000";

    public static IApplicationBuilder UseSecurityHeaders(this IApplicationBuilder app)
    {
        return app.Use((context, next) =>
        {
            // At the last moment, because the exception handler clears the headers set before it
            context.Response.OnStarting(() =>
            {
                var headers = context.Response.Headers;
                headers.ContentSecurityPolicy = CONTENT_SECURITY_POLICY;
                headers["Referrer-Policy"] = "no-referrer";
                headers.StrictTransportSecurity = STRICT_TRANSPORT_SECURITY;
                headers.XContentTypeOptions = "nosniff";
                headers["X-Robots-Tag"] = "noindex";
                if (context.Request.Path.StartsWithSegments(API_PATH) == true)
                {
                    // An error on the way to an answer that may be cached must not be cached itself
                    var isCached = context.Items.ContainsKey(_cachingKey) == true
                        && context.Response.StatusCode == StatusCodes.Status200OK;
                    headers.CacheControl = isCached == true ? CACHED : NOT_CACHED;
                }

                return Task.CompletedTask;
            });
            return next(context);
        });
    }

    /// <summary>
    /// Lets the browser keep this answer. Every other answer under /api is never kept.
    /// </summary>
    public static void AllowCaching(this HttpContext context)
    {
        context.Items[_cachingKey] = true;
    }

    public static IApplicationBuilder UseChangeHeaderCheck(this IApplicationBuilder app)
    {
        return app.Use((context, next) =>
        {
            var method = context.Request.Method;
            var isChange = HttpMethods.IsGet(method) == false && HttpMethods.IsHead(method) == false;
            if (isChange == true && context.Request.Headers.ContainsKey(CHANGE_HEADER) == false)
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return Task.CompletedTask;
            }

            return next(context);
        });
    }
}
