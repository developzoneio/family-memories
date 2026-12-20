using FamilyMemories.Domain.Access;
using FamilyMemories.Domain.Posts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FamilyMemories.Infrastructure.Persistence;

public sealed class PostConfiguration : IEntityTypeConfiguration<Post>
{
    public void Configure(EntityTypeBuilder<Post> builder)
    {
        builder.ToTable("posts");
        builder.HasKey(post => post.Id);
        builder.Property(post => post.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(post => post.AuthorId).HasColumnName("author_id");
        builder.Property(post => post.RequestId).HasColumnName("request_id");
        builder.Property(post => post.CreatedAt).HasColumnName("created_at");
        builder.Property(post => post.Date).HasColumnName("post_date");
        builder.Property(post => post.Caption).HasColumnName("caption").HasMaxLength(Post.MAX_CAPTION_LENGTH);
        builder.Property(post => post.EditedAt).HasColumnName("edited_at");

        // What a person posted stays under their name (FR-717)
        builder.HasOne<Member>().WithMany().HasForeignKey(post => post.AuthorId).OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(post => new { post.AuthorId, post.RequestId }).IsUnique()
            .HasDatabaseName("ux_posts_author_id_request_id");
        builder.HasIndex(post => new { post.CreatedAt, post.Id }).HasDatabaseName("ix_posts_created_at_id");
        builder.HasIndex(post => new { post.Date, post.Id }).HasDatabaseName("ix_posts_post_date_id");
    }
}
