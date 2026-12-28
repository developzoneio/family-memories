using System.Security.Claims;
using FamilyMemories.Api.Access;
using FamilyMemories.Application.Posts;
using FamilyMemories.Domain.Posts;

namespace FamilyMemories.Api.Posts;

/// <summary>
/// Setting, removing and reading reactions (SPEC-007 plan §5). A static class only because C# requires one for
/// extension methods (Backend Design CON-05).
/// </summary>
public static class ReactionEndpointExtensions
{
    private const string OWN_PATH = "/api/posts/{id}/reaction";

    public static IEndpointRouteBuilder MapReactionEndpoints(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapGet("/api/posts/{id}/reactions", ListAsync);
        endpoints.MapPut(OWN_PATH, SetAsync);
        endpoints.MapDelete(OWN_PATH, RemoveAsync);
        return endpoints;
    }

    private static async Task<ReactionsResponse> ListAsync(
        Guid id, ReactionService reactions, CancellationToken cancellationToken)
    {
        var views = await reactions.ListAsync(id, cancellationToken);
        return new ReactionsResponse(views.Select(view => new ReactionResponse(view.Name, view.Kind.ToName())));
    }

    private static async Task<PostResponse> SetAsync(
        Guid id, ReactionRequest request, ClaimsPrincipal user, ReactionService reactions,
        CancellationToken cancellationToken)
    {
        var member = user.GetMember();
        var post = await reactions.SetAsync(id, request.Kind.ToReactionKind(), member.Id, cancellationToken);
        return post.ToResponse(member);
    }

    private static async Task<PostResponse> RemoveAsync(
        Guid id, ClaimsPrincipal user, ReactionService reactions, CancellationToken cancellationToken)
    {
        var member = user.GetMember();
        var post = await reactions.RemoveAsync(id, member.Id, cancellationToken);
        return post.ToResponse(member);
    }
}
