using FamilyMemories.Domain.Photos;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Net.Http.Headers;

namespace FamilyMemories.Api.Photos;

/// <summary>
/// Reads the one photo of an upload as it arrives. The framework's own form reader would first keep the whole file in
/// memory or in a temporary folder.
/// </summary>
public sealed class PhotoForm
{
    private const string FIELD = "photo";

    // RFC 2046 section 5.1.1
    private const int MAX_BOUNDARY = 70;

    private readonly MultipartReader _reader;

    private PhotoForm(MultipartReader reader, Stream photo)
    {
        _reader = reader;
        Photo = photo;
    }

    /// <exception cref="PhotoMissingException">The request does not start with a photo.</exception>
    /// <exception cref="PhotoTooLargeException">The request is larger than a photo can be.</exception>
    public static async Task<PhotoForm> OpenAsync(HttpRequest request, CancellationToken cancellationToken)
    {
        if (MediaTypeHeaderValue.TryParse(request.ContentType, out var type) == false
            || type.MediaType.Equals("multipart/form-data", StringComparison.OrdinalIgnoreCase) == false
            || HeaderUtilities.RemoveQuotes(type.Boundary).Value is not { Length: > 0 and <= MAX_BOUNDARY } boundary)
        {
            throw new PhotoMissingException();
        }

        var reader = new MultipartReader(boundary, request.Body);
        var section = await ReadSectionAsync(reader, cancellationToken);
        if (ContentDispositionHeaderValue.TryParse(section?.ContentDisposition, out var disposition) == false
            || disposition.IsFileDisposition() == false
            || HeaderUtilities.RemoveQuotes(disposition.Name).Equals(FIELD, StringComparison.Ordinal) == false)
        {
            throw new PhotoMissingException();
        }

        return new PhotoForm(reader, section!.Body);
    }

    /// <summary>
    /// Reads a refused request to its end and throws it away, writing nothing.
    /// </summary>
    /// <exception cref="PhotoTooLargeException">The request is larger than a photo can be.</exception>
    /// <exception cref="PhotoMissingException">The request ended too early.</exception>
    public static async Task DiscardAsync(HttpRequest request, CancellationToken cancellationToken)
    {
        try
        {
            await request.Body.CopyToAsync(Stream.Null, cancellationToken);
        }
        catch (BadHttpRequestException exception)
            when (exception.StatusCode == StatusCodes.Status413PayloadTooLarge)
        {
            throw new PhotoTooLargeException();
        }
        catch (IOException)
        {
            throw new PhotoMissingException();
        }
    }

    public Stream Photo { get; }

    /// <summary>
    /// Makes sure that nothing follows the photo, which would otherwise be lost without a word.
    /// </summary>
    /// <exception cref="PhotoMissingException">The request holds more than the photo.</exception>
    public async Task EndAsync(CancellationToken cancellationToken)
    {
        if (await ReadSectionAsync(_reader, cancellationToken) is not null)
        {
            throw new PhotoMissingException();
        }
    }

    private static async Task<MultipartSection?> ReadSectionAsync(
        MultipartReader reader, CancellationToken cancellationToken)
    {
        try
        {
            return await reader.ReadNextSectionAsync(cancellationToken);
        }
        catch (BadHttpRequestException exception)
            when (exception.StatusCode == StatusCodes.Status413PayloadTooLarge)
        {
            throw new PhotoTooLargeException();
        }
        catch (Exception exception) when (exception is IOException or InvalidDataException)
        {
            throw new PhotoMissingException();
        }
    }
}
