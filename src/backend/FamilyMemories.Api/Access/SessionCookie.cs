using FamilyMemories.Domain.Access;

namespace FamilyMemories.Api.Access;

/// <summary>
/// The cookie that keeps a device signed in (SPEC-004 plan §4).
/// </summary>
public sealed class SessionCookie
{
    // With this prefix, browsers refuse the cookie unless it is secure and belongs to this host alone
    public const string NAME = "__Host-family-memories";

    public string? Read(HttpContext context)
    {
        return context.Request.Cookies[NAME];
    }

    public void Write(HttpContext context, string token, MemberRole role)
    {
        context.Response.Cookies.Append(NAME, token, CreateOptions(Session.GetLifetime(role)));
    }

    public void Delete(HttpContext context)
    {
        context.Response.Cookies.Delete(NAME, CreateOptions(null));
    }

    private CookieOptions CreateOptions(TimeSpan? lifetime)
    {
        return new CookieOptions
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = "/",
            MaxAge = lifetime,
        };
    }
}
