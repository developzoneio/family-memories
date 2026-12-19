namespace FamilyMemories.Api.Photos;

public sealed record StorageResponse(long OriginalsBytes, long RenditionsBytes, long FreeBytes, string Level);
