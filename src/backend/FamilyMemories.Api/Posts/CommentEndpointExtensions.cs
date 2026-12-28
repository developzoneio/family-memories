using System.Security.Claims;
using FamilyMemories.Api.Access;
using FamilyMemories.Application.Access;
using FamilyMemories.Application.Posts;

namespace FamilyMemories.Api.Posts;

/// <summary>
/// Writing, reading and deleting comments (SPEC-007 plan §5). A static class only because C# requires one for
/// extension methods (Backend Design CON-05).
/// </summary>
public static class CommentEndpointExtensions
{
    private const string POST_PATH = "/api/posts/{id}/comments";

    public static IEndpointRouteBuilder MapCommentEndpoints(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapGet(POST_PATH, ListAsync);
        endpoints.MapPost(POST_PATH, WriteAsync);
        endpoints.MapDelete("/api/comments/{id}", DeleteAsync);
        return endpoints;
    }

    private static async Task<CommentsResponse> ListAsync(
        Guid id, ClaimsPrincipal user, CommentService comments, CancellationToken cancellationToken)
    {
        var member = user.GetMember();
        var views = await comments.ListAsync(id, cancellationToken);
        return new CommentsResponse(views.Select(view => CreateResponse(view, member)));
    }

    private static async Task<IResult> WriteAsync(
        Guid id, NewCommentRequest request, ClaimsPrincipal user, CommentService comments,
        CancellationToken cancellationToken)
    {
        var member = user.GetMember();
        var view = await comments.AddAsync(id, request.RequestId, request.Text, member.Id, cancellationToken);
        return Results.Created((string?)null, CreateResponse(view, member));
    }

    private static async Task<IResult> DeleteAsync(
        Guid id, ClaimsPrincipal user, CommentService comments, CancellationToken cancellationToken)
    {
        await comments.DeleteAsync(id, user.GetMember(), cancellationToken);
        return Results.NoContent();
    }

    private static CommentResponse CreateResponse(CommentView view, CurrentMember viewer)
    {
        return new CommentResponse(
            view.Comment.Id,
            view.AuthorName,
            view.Comment.CreatedAt,
            view.Comment.Text,
            view.Comment.CanBeDeletedBy(viewer.Id, viewer.Role));
    }
}
