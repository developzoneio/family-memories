using FamilyMemories.Api.Photos;
using FamilyMemories.Application.Access;
using FamilyMemories.Application.Photos;

namespace FamilyMemories.Api.Access;

/// <summary>
/// What only the Admin does (SPEC-004 plan §4; SPEC-005 plan §5). A static class only because C# requires
/// one for extension methods (Backend Design CON-05).
/// </summary>
public static class AdminEndpointExtensions
{
    public static IEndpointRouteBuilder MapAdminEndpoints(this IEndpointRouteBuilder endpoints)
    {
        // For the Admin only, including a route added later whose author forgets
        var group = endpoints.MapGroup("/api/admin")
            .RequireAuthorization(AccessServiceCollectionExtensions.ADMIN_POLICY);
        group.MapPost("/sign-in", SignInAsync).AllowAnonymous().RequireRateLimiting(AttemptLimits.ADMIN_POLICY);
        group.MapGet("/people", ListPeopleAsync);
        group.MapPost("/people", AddPersonAsync);
        group.MapPatch("/people/{id}", RenamePersonAsync);
        group.MapPost("/people/{id}/link", ReplaceLinkAsync);
        group.MapPost("/people/{id}/revoke", RevokeAsync);
        group.MapGet("/storage", GetStorageAsync);
        return endpoints;
    }

    private static async Task<MeResponse> SignInAsync(
        AdminSignInRequest request,
        HttpContext context,
        AdminService admins,
        SessionCookie cookie,
        CancellationToken cancellationToken)
    {
        var (member, token) = await admins.SignInAsync(
            request.Username, request.Password, cookie.Read(context), cancellationToken);
        cookie.Write(context, token, member.Role);
        return new MeResponse(member.Name, member.Role.ToString());
    }

    private static async Task<IEnumerable<PersonResponse>> ListPeopleAsync(
        PeopleService people, CancellationToken cancellationToken)
    {
        var members = await people.ListAsync(cancellationToken);
        return members.Select(member =>
            new PersonResponse(member.Id, member.Name, member.State.ToString(), member.LastUsedAt));
    }

    private static async Task<NewLinkResponse> AddPersonAsync(
        PersonRequest request, PeopleService people, CancellationToken cancellationToken)
    {
        var (id, code) = await people.AddAsync(request.Name ?? string.Empty, cancellationToken);
        return new NewLinkResponse(id, code);
    }

    private static async Task<IResult> RenamePersonAsync(
        Guid id, PersonRequest request, PeopleService people, CancellationToken cancellationToken)
    {
        await people.RenameAsync(id, request.Name ?? string.Empty, cancellationToken);
        return Results.NoContent();
    }

    private static async Task<NewLinkResponse> ReplaceLinkAsync(
        Guid id, PeopleService people, CancellationToken cancellationToken)
    {
        return new NewLinkResponse(id, await people.ReplaceLinkAsync(id, cancellationToken));
    }

    private static async Task<IResult> RevokeAsync(
        Guid id, PeopleService people, CancellationToken cancellationToken)
    {
        await people.RevokeAsync(id, cancellationToken);
        return Results.NoContent();
    }

    private static async Task<StorageResponse> GetStorageAsync(
        PhotoService photos, CancellationToken cancellationToken)
    {
        var usage = await photos.GetUsageAsync(cancellationToken);
        return new StorageResponse(
            usage.OriginalsBytes, usage.RenditionsBytes, usage.FreeBytes, usage.Level.ToString());
    }
}
