using System.Security.Claims;
using FamilyMemories.Application.Access;

namespace FamilyMemories.Api.Access;

/// <summary>
/// Entering with a personal link, and leaving (SPEC-004 plan §4). A static class only because C# requires one for
/// extension methods (Backend Design CON-05).
/// </summary>
public static class AccessEndpointExtensions
{
    public static IEndpointRouteBuilder MapAccessEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/access");
        group.MapPost("/enter", EnterAsync).AllowAnonymous().RequireRateLimiting(AttemptLimits.LINK_POLICY);
        group.MapGet("/me", GetMe);
        group.MapPost("/sign-out", SignOutAsync);
        return endpoints;
    }

    private static async Task<MeResponse> EnterAsync(
        EnterRequest request,
        HttpContext context,
        LinkService links,
        SessionCookie cookie,
        CancellationToken cancellationToken)
    {
        var (member, token) = await links.EnterAsync(request.Code, cookie.Read(context), cancellationToken);
        cookie.Write(context, token, member.Role);
        return new MeResponse(member.Name, member.Role.ToString());
    }

    private static MeResponse GetMe(ClaimsPrincipal user)
    {
        return new MeResponse(user.FindFirstValue(ClaimTypes.Name)!, user.FindFirstValue(ClaimTypes.Role)!);
    }

    private static async Task<IResult> SignOutAsync(
        HttpContext context,
        SessionService sessions,
        SessionCookie cookie,
        CancellationToken cancellationToken)
    {
        await sessions.EndAsync(cookie.Read(context), cancellationToken);
        cookie.Delete(context);
        return Results.NoContent();
    }
}
