using FamilyMemories.Domain.Photos;

namespace FamilyMemories.Application.Photos;

/// <summary>
/// The space that the photos use, and what is left on their disk.
/// </summary>
public sealed record StorageUsage(long OriginalsBytes, long RenditionsBytes, long FreeBytes, FreeSpaceLevel Level);
