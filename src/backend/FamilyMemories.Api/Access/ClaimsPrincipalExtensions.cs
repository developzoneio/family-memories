using System.Security.Claims;
using FamilyMemories.Application.Access;
using FamilyMemories.Domain.Access;

namespace FamilyMemories.Api.Access;

/// <summary>
/// Reads who is making the request from their session. A static class only because C# requires one for extension
/// methods (Backend Design CON-05).
/// </summary>
public static class ClaimsPrincipalExtensions
{
    public static CurrentMember GetMember(this ClaimsPrincipal user)
    {
        return new CurrentMember(
            Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!),
            user.FindFirstValue(ClaimTypes.Name)!,
            Enum.Parse<MemberRole>(user.FindFirstValue(ClaimTypes.Role)!));
    }
}
