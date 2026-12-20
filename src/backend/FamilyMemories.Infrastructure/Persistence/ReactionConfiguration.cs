using FamilyMemories.Domain.Access;
using FamilyMemories.Domain.Posts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace FamilyMemories.Infrastructure.Persistence;

public sealed class ReactionConfiguration : IEntityTypeConfiguration<Reaction>
{
    private const int MAX_KIND_LENGTH = 10;

    private static readonly ValueConverter<ReactionKind, string> _kindConverter = new(
        kind => kind.ToString().ToLowerInvariant(),
        name => Enum.Parse<ReactionKind>(name, ignoreCase: true));

    public void Configure(EntityTypeBuilder<Reaction> builder)
    {
        builder.ToTable("reactions");
        builder.HasKey(reaction => new { reaction.PostId, reaction.MemberId });
        builder.Property(reaction => reaction.PostId).HasColumnName("post_id");
        builder.Property(reaction => reaction.MemberId).HasColumnName("member_id");
        builder.Property(reaction => reaction.Kind).HasColumnName("kind").HasConversion(_kindConverter)
            .HasMaxLength(MAX_KIND_LENGTH);
        builder.Property(reaction => reaction.CreatedAt).HasColumnName("created_at");

        builder.HasOne<Post>().WithMany().HasForeignKey(reaction => reaction.PostId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Member>().WithMany().HasForeignKey(reaction => reaction.MemberId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(reaction => reaction.MemberId).HasDatabaseName("ix_reactions_member_id");
    }
}
