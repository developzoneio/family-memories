using System.Security.Claims;
using System.Text.Encodings.Web;
using FamilyMemories.Application.Access;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;

namespace FamilyMemories.Api.Access;

/// <summary>
/// Recognizes the member by the session cookie, with a database lookup on each request, so that revoking works at
/// once (SPEC-004 plan DEC-401).
/// </summary>
public sealed class SessionAuthenticationHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory loggerFactory,
    UrlEncoder encoder,
    SessionService sessions,
    SessionCookie cookie)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, loggerFactory, encoder)
{
    public const string SCHEME = "Session";

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        // Public routes must not depend on the database: the liveness check answers without one
        var isPublic = Context.GetEndpoint()?.Metadata.GetMetadata<IAllowAnonymous>() is not null;
        var token = cookie.Read(Context);
        if (isPublic == true || string.IsNullOrEmpty(token) == true)
        {
            return AuthenticateResult.NoResult();
        }

        var session = await sessions.FindAsync(token, Context.RequestAborted);
        if (session is null)
        {
            return AuthenticateResult.NoResult();
        }

        if (session.IsUseRecorded == true)
        {
            cookie.Write(Context, token, session.Member.Role);
        }

        return AuthenticateResult.Success(new AuthenticationTicket(CreatePrincipal(session.Member), SCHEME));
    }

    private ClaimsPrincipal CreatePrincipal(CurrentMember member)
    {
        Claim[] claims =
        [
            new(ClaimTypes.NameIdentifier, member.Id.ToString()),
            new(ClaimTypes.Name, member.Name),
            new(ClaimTypes.Role, member.Role.ToString()),
        ];
        return new ClaimsPrincipal(new ClaimsIdentity(claims, SCHEME));
    }
}
