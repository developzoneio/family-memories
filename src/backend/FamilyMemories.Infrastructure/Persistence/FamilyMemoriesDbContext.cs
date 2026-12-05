using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.Infrastructure.Persistence;

/// <summary>
/// The single application database context (Backend Design DAT-01).
/// </summary>
/// <remarks>
/// Empty in SPEC-001: the baseline migration creates no product tables (DAT-06). Each later specification adds
/// its own entities.
/// </remarks>
public sealed class FamilyMemoriesDbContext(DbContextOptions<FamilyMemoriesDbContext> options) : DbContext(options)
{
}
