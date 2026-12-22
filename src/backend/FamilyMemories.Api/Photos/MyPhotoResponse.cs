namespace FamilyMemories.Api.Photos;

/// <param name="PostId">The post the photo is in, or <c>null</c> if it is in none.</param>
/// <param name="PostPhotoCount">How many photos that post has, this one included. 0 if it is in none.</param>
public sealed record MyPhotoResponse(
    Guid Id, string State, int? Width, int? Height, Guid? PostId, int PostPhotoCount);
