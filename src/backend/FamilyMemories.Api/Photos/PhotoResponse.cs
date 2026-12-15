namespace FamilyMemories.Api.Photos;

/// <param name="Width">Of the upright photo. Empty until its renditions are made, as is the height.</param>
public sealed record PhotoResponse(Guid Id, string State, int? Width, int? Height);
