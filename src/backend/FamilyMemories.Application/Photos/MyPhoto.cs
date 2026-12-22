using FamilyMemories.Domain.Photos;

namespace FamilyMemories.Application.Photos;

/// <summary>
/// One of a person's own photos, and the post it is in, which decides the warning before deleting it (SPEC-007 plan
/// §5).
/// </summary>
/// <param name="PostId">The post the photo is in, or <c>null</c> if it is in none.</param>
/// <param name="PostPhotoCount">How many photos that post has, this one included. 0 if it is in none.</param>
public sealed record MyPhoto(Photo Photo, Guid? PostId, int PostPhotoCount);
