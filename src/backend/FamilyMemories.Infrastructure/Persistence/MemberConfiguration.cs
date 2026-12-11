using FamilyMemories.Domain.Access;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FamilyMemories.Infrastructure.Persistence;

public sealed class MemberConfiguration : IEntityTypeConfiguration<Member>
{
    private const int MAX_ROLE_LENGTH = 10;

    public void Configure(EntityTypeBuilder<Member> builder)
    {
        builder.ToTable("members");
        builder.HasKey(member => member.Id);
        builder.Property(member => member.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(member => member.Name).HasColumnName("name").HasMaxLength(Member.MAX_NAME_LENGTH);
        builder.Property(member => member.Role).HasColumnName("role").HasConversion<string>()
            .HasMaxLength(MAX_ROLE_LENGTH);
        builder.Property(member => member.LinkHash).HasColumnName("link_hash");
        builder.Property(member => member.Username).HasColumnName("username").HasMaxLength(Member.MAX_NAME_LENGTH);
        builder.Property(member => member.PasswordHash).HasColumnName("password_hash");
        builder.Property(member => member.CreatedAt).HasColumnName("created_at");

        // A device that is entering while its link is replaced or revoked must not get in
        builder.Property(member => member.AccessChangedAt).HasColumnName("access_changed_at").IsConcurrencyToken();

        builder.Property(member => member.EnteredAt).HasColumnName("entered_at");
        builder.Property(member => member.LastUsedAt).HasColumnName("last_used_at");
        builder.Property(member => member.RevokedAt).HasColumnName("revoked_at");
        builder.Ignore(member => member.State);

        builder.HasIndex(member => member.LinkHash).IsUnique().HasDatabaseName("ux_members_link_hash");

        // At most one Admin, whatever the code does (SPEC-004 FR-401)
        builder.HasIndex(member => member.Role).IsUnique().HasFilter($"role = '{nameof(MemberRole.Admin)}'")
            .HasDatabaseName("ux_members_one_admin");
    }
}
