using System.Security.Claims;
using FamilyMemories.Api.Access;
using FamilyMemories.Api.Photos;
using FamilyMemories.Application.Access;
using FamilyMemories.Application.Posts;
using FamilyMemories.Domain.Access;
using FamilyMemories.Domain.Posts;

namespace FamilyMemories.Api.Posts;

/// <summary>
/// Making, reading, changing and deleting posts, and the timeline (SPEC-007 plan §5). A static class only because C#
/// requires one for extension methods (Backend Design CON-05).
/// </summary>
public static class PostEndpointExtensions
{
    public static IEndpointRouteBuilder MapPostEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/posts");
        group.MapPost("/", MakeAsync);
        group.MapGet("/", ListAsync);
        group.MapGet("/{id}", GetAsync);
        group.MapPatch("/{id}", ChangeAsync);
        group.MapDelete("/{id}", DeleteAsync);

        var timeline = endpoints.MapGroup("/api/timeline");
        timeline.MapGet("/", TimelineAsync);
        timeline.MapGet("/months", MonthsAsync);
        return endpoints;
    }

    private static async Task<IResult> MakeAsync(
        NewPostRequest request, ClaimsPrincipal user, PostService posts, CancellationToken cancellationToken)
    {
        var member = user.GetMember();
        var post = await posts.AddAsync(
            request.RequestId, request.PhotoIds ?? [], request.Date, request.Caption, member.Id, cancellationToken);
        return Results.Created((string?)null, CreateResponse(post, member));
    }

    /// <param name="after">The <c>next</c> of the part before, or nothing for the newest posts.</param>
    private static async Task<PostPageResponse> ListAsync(
        PostCursor? after, ClaimsPrincipal user, PostService posts, CancellationToken cancellationToken)
    {
        var member = user.GetMember();
        var page = await posts.ListAsync(after, member.Id, cancellationToken);
        return new PostPageResponse(
            page.Posts.Select(post => CreateResponse(post, member)), page.Next?.ToString());
    }

    /// <param name="month">Where the list starts, like <c>2025-02</c>, or nothing for the newest posts.</param>
    /// <param name="after">The <c>next</c> of the part before, or nothing for the start.</param>
    private static async Task<PostPageResponse> TimelineAsync(
        TimelineMonth? month, TimelineCursor? after, ClaimsPrincipal user, PostService posts,
        CancellationToken cancellationToken)
    {
        var member = user.GetMember();
        var page = await posts.ListTimelineAsync(month, after, member.Id, cancellationToken);
        return new PostPageResponse(
            page.Posts.Select(post => CreateResponse(post, member)), page.Next?.ToString());
    }

    private static async Task<TimelineMonthsResponse> MonthsAsync(
        PostService posts, CancellationToken cancellationToken)
    {
        var months = await posts.ListMonthsAsync(cancellationToken);
        return new TimelineMonthsResponse(months.Select(month => month.ToString()));
    }

    private static async Task<PostResponse> GetAsync(
        Guid id, ClaimsPrincipal user, PostService posts, CancellationToken cancellationToken)
    {
        var member = user.GetMember();
        return CreateResponse(await posts.GetAsync(id, member.Id, cancellationToken), member);
    }

    private static async Task<PostResponse> ChangeAsync(
        Guid id, ChangePostRequest request, ClaimsPrincipal user, PostService posts,
        CancellationToken cancellationToken)
    {
        var member = user.GetMember();
        var post = await posts.ChangeAsync(id, request.Date, request.Caption, member, cancellationToken);
        return CreateResponse(post, member);
    }

    /// <param name="photos">
    /// <c>keep</c> (also when missing), or <c>delete</c> for the Admin and a post of a revoked person.
    /// </param>
    private static async Task<IResult> DeleteAsync(Guid id, string? photos, ClaimsPrincipal user, PostService posts)
    {
        bool? withPhotos = photos switch
        {
            null or "keep" => false,
            "delete" => true,
            _ => null,
        };
        if (withPhotos is null)
        {
            return Results.Problem(statusCode: StatusCodes.Status400BadRequest);
        }

        await posts.DeleteAsync(id, user.GetMember(), withPhotos.Value);
        return Results.NoContent();
    }

    private static PostResponse CreateResponse(PostView view, CurrentMember viewer)
    {
        var isAdmin = viewer.Role == MemberRole.Admin;
        return new PostResponse(
            view.Post.Id,
            view.AuthorName,
            isAdmin == true ? view.IsAuthorRevoked : null,
            view.Post.CreatedAt,
            view.Post.Date,
            view.Post.Caption,
            view.Post.EditedAt is not null,
            view.Photos.Select(photo =>
                new PhotoResponse(photo.Id, photo.State.ToString(), photo.Width, photo.Height)),
            view.CommentCount,
            view.Reactions.ToDictionary(reaction => ToName(reaction.Key), reaction => reaction.Value),
            view.MyReaction is { } kind ? ToName(kind) : null,
            view.Post.CanBeChangedBy(viewer.Id),
            view.Post.CanBeDeletedBy(viewer.Id, viewer.Role));
    }

    /// <returns>The name of the kind, as in the database: <c>heart</c>, <c>like</c>, ... (plan §3).</returns>
    private static string ToName(ReactionKind kind)
    {
        return kind.ToString().ToLowerInvariant();
    }
}
