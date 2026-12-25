using System.Security.Claims;
using FamilyMemories.Api.Access;
using FamilyMemories.Api.Security;
using FamilyMemories.Application.Photos;
using FamilyMemories.Domain.Photos;
using Microsoft.AspNetCore.Mvc;

namespace FamilyMemories.Api.Photos;

/// <summary>
/// Uploading, listing, showing, retrying and deleting photos (SPEC-005 plan §5). A static class only because C#
/// requires one for extension methods (Backend Design CON-05).
/// </summary>
public static class PhotoEndpointExtensions
{
    // The largest photo and 1 MiB for the form around it
    private const int MAX_REQUEST_BYTES = 27_262_976;

    private const string RENDITION_TYPE = "image/webp";

    public static IEndpointRouteBuilder MapPhotoEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/photos");
        group.MapPost("/", UploadAsync).WithMetadata(new RequestSizeLimitAttribute(MAX_REQUEST_BYTES));
        group.MapGet("/mine", ListMineAsync);
        group.MapGet("/{id}/small", GetSmallAsync);
        group.MapGet("/{id}/medium", GetMediumAsync);
        group.MapGet("/{id}/large", GetLargeAsync);
        group.MapPost("/{id}/retry", RetryAsync);
        group.MapDelete("/{id}", DeleteAsync);
        return endpoints;
    }

    private static async Task<IResult> UploadAsync(
        HttpRequest request, ClaimsPrincipal user, PhotoService photos, PhotoRenditionWakeup wakeup,
        ILogger<PhotoService> logger, CancellationToken cancellationToken)
    {
        try
        {
            photos.EnsureRoomForUpload();
        }
        catch (PhotoStorageFullException exception)
        {
            // The free bytes only: no file name and no photo data (NFR-504)
            logger.LogWarning(
                "A photo was refused because the photo disk is almost full. FreeBytes={FreeBytes}",
                exception.FreeBytes);

            // An answer sent earlier could close the connection first, and the page would blame the network
            await PhotoForm.DiscardAsync(request, cancellationToken);
            throw;
        }

        var form = await PhotoForm.OpenAsync(request, cancellationToken);
        using var incoming = await photos.ReceiveAsync(form.Photo, cancellationToken);
        await form.EndAsync(cancellationToken);
        var photo = await photos.StoreAsync(incoming, user.GetMember().Id);
        wakeup.Notify();
        return Results.Created((string?)null, new StoredPhotoResponse(photo.Id, photo.State.ToString()));
    }

    private static async Task<IEnumerable<MyPhotoResponse>> ListMineAsync(
        ClaimsPrincipal user, PhotoService photos, CancellationToken cancellationToken)
    {
        var mine = await photos.ListMineAsync(user.GetMember().Id, cancellationToken);
        return mine.Select(row => new MyPhotoResponse(
            row.Photo.Id, row.Photo.State.ToString(), row.Photo.Width, row.Photo.Height, row.PostId,
            row.PostPhotoCount));
    }

    private static Task<IResult> GetSmallAsync(
        Guid id, ClaimsPrincipal user, HttpContext context, PhotoService photos, CancellationToken cancellationToken)
    {
        return GetRenditionAsync(id, RenditionSize.Small, user, context, photos, cancellationToken);
    }

    private static Task<IResult> GetMediumAsync(
        Guid id, ClaimsPrincipal user, HttpContext context, PhotoService photos, CancellationToken cancellationToken)
    {
        return GetRenditionAsync(id, RenditionSize.Medium, user, context, photos, cancellationToken);
    }

    private static Task<IResult> GetLargeAsync(
        Guid id, ClaimsPrincipal user, HttpContext context, PhotoService photos, CancellationToken cancellationToken)
    {
        return GetRenditionAsync(id, RenditionSize.Large, user, context, photos, cancellationToken);
    }

    private static async Task<IResult> GetRenditionAsync(
        Guid id, RenditionSize size, ClaimsPrincipal user, HttpContext context, PhotoService photos,
        CancellationToken cancellationToken)
    {
        var rendition = await photos.OpenRenditionAsync(id, size, user.GetMember().Id, cancellationToken);

        // A rendition never changes under the same address
        context.AllowCaching();
        return Results.Stream(rendition, RENDITION_TYPE);
    }

    private static async Task<IResult> RetryAsync(
        Guid id, ClaimsPrincipal user, PhotoService photos, PhotoRenditionWakeup wakeup,
        CancellationToken cancellationToken)
    {
        await photos.RetryAsync(id, user.GetMember(), cancellationToken);
        wakeup.Notify();
        return Results.NoContent();
    }

    /// <param name="expected">
    /// What the page warned: <c>unposted</c> (also when missing), <c>posted</c> or <c>last</c>.
    /// </param>
    private static async Task<IResult> DeleteAsync(
        Guid id, string? expected, ClaimsPrincipal user, PhotoService photos, CancellationToken cancellationToken)
    {
        PhotoWarning? warning = expected switch
        {
            null or "unposted" => PhotoWarning.Unposted,
            "posted" => PhotoWarning.Posted,
            "last" => PhotoWarning.Last,
            _ => null,
        };
        if (warning is null)
        {
            return Results.Problem(statusCode: StatusCodes.Status400BadRequest);
        }

        await photos.DeleteAsync(id, warning.Value, user.GetMember(), cancellationToken);
        return Results.NoContent();
    }
}
