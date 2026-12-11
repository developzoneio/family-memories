namespace FamilyMemories.Api.Access;

public sealed record PersonResponse(Guid Id, string Name, string State, DateTimeOffset? LastUsedAt);
