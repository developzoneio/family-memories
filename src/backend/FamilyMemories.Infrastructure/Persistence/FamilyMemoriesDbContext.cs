using FamilyMemories.Domain.Access;
using FamilyMemories.Domain.Photos;
using FamilyMemories.Domain.Posts;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.Infrastructure.Persistence;

/// <summary>
/// The single application database context (Backend Design DAT-01).
/// </summary>
public sealed class FamilyMemoriesDbContext(DbContextOptions<FamilyMemoriesDbContext> options) : DbContext(options)
{
    public DbSet<Member> Members => Set<Member>();

    public DbSet<Session> Sessions => Set<Session>();

    public DbSet<Photo> Photos => Set<Photo>();

    public DbSet<Post> Posts => Set<Post>();

    public DbSet<PostPhoto> PostPhotos => Set<PostPhoto>();

    public DbSet<Comment> Comments => Set<Comment>();

    public DbSet<Reaction> Reactions => Set<Reaction>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(FamilyMemoriesDbContext).Assembly);
    }
}
