namespace FamilyMemories.Api.Access;

/// <param name="Id">Whose link it is.</param>
/// <param name="Code">
/// The end of the link. The page adds its own address before it, because the API does not know the domain.
/// </param>
public sealed record NewLinkResponse(Guid Id, string Code);
