using FamilyMemories.Domain.Photos;
using FamilyMemories.Domain.Posts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FamilyMemories.Infrastructure.Persistence;

public sealed class PostPhotoConfiguration : IEntityTypeConfiguration<PostPhoto>
{
    public void Configure(EntityTypeBuilder<PostPhoto> builder)
    {
        builder.ToTable("post_photos");
        builder.HasKey(link => link.PhotoId);
        builder.Property(link => link.PhotoId).HasColumnName("photo_id").ValueGeneratedNever();
        builder.Property(link => link.PostId).HasColumnName("post_id");
        builder.Property(link => link.Position).HasColumnName("position");

        // Deleting either side deletes the link only: a post never takes its photos with it (FR-708)
        builder.HasOne<Photo>().WithOne().HasForeignKey<PostPhoto>(link => link.PhotoId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Post>().WithMany().HasForeignKey(link => link.PostId).OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(link => new { link.PostId, link.Position }).IsUnique()
            .HasDatabaseName("ux_post_photos_post_id_position");
    }
}
