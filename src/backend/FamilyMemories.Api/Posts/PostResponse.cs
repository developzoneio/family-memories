using FamilyMemories.Api.Photos;

namespace FamilyMemories.Api.Posts;

public sealed record PostResponse(
    Guid Id,
    string Author,
    DateTimeOffset CreatedAt,
    DateOnly Date,
    string? Caption,
    bool IsEdited,
    IEnumerable<PhotoResponse> Photos);
