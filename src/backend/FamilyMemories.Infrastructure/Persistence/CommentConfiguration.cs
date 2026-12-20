using FamilyMemories.Domain.Access;
using FamilyMemories.Domain.Posts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FamilyMemories.Infrastructure.Persistence;

public sealed class CommentConfiguration : IEntityTypeConfiguration<Comment>
{
    public void Configure(EntityTypeBuilder<Comment> builder)
    {
        builder.ToTable("comments");
        builder.HasKey(comment => comment.Id);
        builder.Property(comment => comment.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(comment => comment.PostId).HasColumnName("post_id");
        builder.Property(comment => comment.AuthorId).HasColumnName("author_id");
        builder.Property(comment => comment.RequestId).HasColumnName("request_id");
        builder.Property(comment => comment.CreatedAt).HasColumnName("created_at");
        builder.Property(comment => comment.Text).HasColumnName("text").HasMaxLength(Comment.MAX_TEXT_LENGTH);

        builder.HasOne<Post>().WithMany().HasForeignKey(comment => comment.PostId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Member>().WithMany().HasForeignKey(comment => comment.AuthorId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(comment => new { comment.AuthorId, comment.RequestId }).IsUnique()
            .HasDatabaseName("ux_comments_author_id_request_id");
        builder.HasIndex(comment => new { comment.PostId, comment.CreatedAt, comment.Id })
            .HasDatabaseName("ix_comments_post_id_created_at_id");
    }
}
