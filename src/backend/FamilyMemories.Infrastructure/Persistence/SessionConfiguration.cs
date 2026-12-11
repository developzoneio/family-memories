using FamilyMemories.Domain.Access;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FamilyMemories.Infrastructure.Persistence;

public sealed class SessionConfiguration : IEntityTypeConfiguration<Session>
{
    public void Configure(EntityTypeBuilder<Session> builder)
    {
        builder.ToTable("sessions");
        builder.HasKey(session => session.Id);
        builder.Property(session => session.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(session => session.MemberId).HasColumnName("member_id");
        builder.Property(session => session.TokenHash).HasColumnName("token_hash");
        builder.Property(session => session.CreatedAt).HasColumnName("created_at");
        builder.Property(session => session.LastUsedAt).HasColumnName("last_used_at");

        builder.HasOne<Member>().WithMany().HasForeignKey(session => session.MemberId);
        builder.HasIndex(session => session.TokenHash).IsUnique().HasDatabaseName("ux_sessions_token_hash");
        builder.HasIndex(session => session.MemberId).HasDatabaseName("ix_sessions_member_id");
    }
}
