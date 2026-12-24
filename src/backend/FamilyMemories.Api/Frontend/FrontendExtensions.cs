using System.IO.Compression;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.AspNetCore.StaticFiles;

namespace FamilyMemories.Api.Frontend;

/// <summary>
/// Serves the built frontend, so production needs one address and one program (SPEC-003 plan DEP-01).
/// A static class only because C# requires one for extension methods (Backend Design CON-05).
/// </summary>
public static class FrontendExtensions
{
    private const string INDEX_FILE = "index.html";
    private const string ASSETS_PATH = "/assets";
    private const string UNKNOWN_API_PATTERN = "/api/{**path}";

    // The browser asks again every time, so a release is visible at once
    private const string NEVER_CACHED = "no-cache";

    // The build puts a hash of the content in the name of every asset, so a name never changes its content
    private const string CACHED_FOR_LONG = "public, max-age=31536000, immutable";

    public static IServiceCollection AddFrontend(this IServiceCollection services)
    {
        // Used for the assets only, which hold no data, so their size may be seen over HTTPS (SPEC-007 DEC-711)
        services.AddResponseCompression(options => options.EnableForHttps = true);
        services.Configure<BrotliCompressionProviderOptions>(options => options.Level = CompressionLevel.Optimal);
        services.Configure<GzipCompressionProviderOptions>(options => options.Level = CompressionLevel.Optimal);
        return services;
    }

    public static WebApplication UseFrontend(this WebApplication app)
    {
        // In development the Vite server serves the frontend and there are no built files
        if (app.Environment.WebRootFileProvider.GetFileInfo(INDEX_FILE).Exists == false)
        {
            return app;
        }

        // Never for /api: the size of a compressed answer can give away what is in it (BREACH)
        app.UseWhen(
            context => context.Request.Path.StartsWithSegments(ASSETS_PATH),
            assets => assets.UseResponseCompression());
        app.UseStaticFiles(new StaticFileOptions { OnPrepareResponse = SetFileCachePolicy });

        // The address of a page inside the app returns the app, which then shows that page. An unknown address under
        // /api stays an error.
        // Both are open: the frontend files hold no data (SPEC-004 plan §4).
        app.MapFallback(UNKNOWN_API_PATTERN, () => Results.NotFound()).AllowAnonymous();
        app.MapFallbackToFile(
            INDEX_FILE,
            new StaticFileOptions { OnPrepareResponse = context => SetCacheControl(context, NEVER_CACHED) }).AllowAnonymous();
        return app;
    }

    private static void SetFileCachePolicy(StaticFileResponseContext context)
    {
        var isAsset = context.Context.Request.Path.StartsWithSegments(ASSETS_PATH);
        SetCacheControl(context, isAsset ? CACHED_FOR_LONG : NEVER_CACHED);
    }

    private static void SetCacheControl(StaticFileResponseContext context, string cacheControl)
    {
        context.Context.Response.Headers.CacheControl = cacheControl;
    }
}
