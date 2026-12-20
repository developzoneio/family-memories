using System.Security.Claims;
using FamilyMemories.Api.Access;
using FamilyMemories.Api.Photos;
using FamilyMemories.Application.Posts;

namespace FamilyMemories.Api.Posts;

/// <summary>
/// Making posts (SPEC-007 plan §5). A static class only because C# requires one for extension methods (Backend Design
/// CON-05).
/// </summary>
public static class PostEndpointExtensions
{
    public static IEndpointRouteBuilder MapPostEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/posts");
        group.MapPost("/", MakeAsync);
        return endpoints;
    }

    private static async Task<IResult> MakeAsync(
        NewPostRequest request, ClaimsPrincipal user, PostService posts, CancellationToken cancellationToken)
    {
        var post = await posts.AddAsync(
            request.RequestId, request.PhotoIds ?? [], request.Date, request.Caption, user.GetMember().Id,
            cancellationToken);
        return Results.Created((string?)null, CreateResponse(post));
    }

    private static PostResponse CreateResponse(PostView view)
    {
        return new PostResponse(
            view.Post.Id,
            view.AuthorName,
            view.Post.CreatedAt,
            view.Post.Date,
            view.Post.Caption,
            view.Post.EditedAt is not null,
            view.Photos.Select(photo =>
                new PhotoResponse(photo.Id, photo.State.ToString(), photo.Width, photo.Height)));
    }
}
