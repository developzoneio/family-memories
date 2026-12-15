using FamilyMemories.Domain.Access;
using FamilyMemories.Domain.Photos;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace FamilyMemories.Infrastructure.Persistence;

public sealed class PhotoConfiguration : IEntityTypeConfiguration<Photo>
{
    private const int MAX_FORMAT_LENGTH = 10;
    private const int MAX_STATE_LENGTH = 10;
    private const int MAX_FAILURE_LENGTH = 30;

    private static readonly ValueConverter<PhotoFormat, string> _formatConverter = new(
        format => format.ToString().ToLowerInvariant(),
        name => Enum.Parse<PhotoFormat>(name, ignoreCase: true));

    public void Configure(EntityTypeBuilder<Photo> builder)
    {
        builder.ToTable("photos");
        builder.HasKey(photo => photo.Id);
        builder.Property(photo => photo.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(photo => photo.UploaderId).HasColumnName("uploader_id");
        builder.Property(photo => photo.CreatedAt).HasColumnName("created_at");
        builder.Property(photo => photo.OriginalFormat).HasColumnName("original_format")
            .HasConversion(_formatConverter).HasMaxLength(MAX_FORMAT_LENGTH);
        builder.Property(photo => photo.OriginalBytes).HasColumnName("original_bytes");
        builder.Property(photo => photo.OriginalSha256).HasColumnName("original_sha256");
        builder.Property(photo => photo.Width).HasColumnName("width");
        builder.Property(photo => photo.Height).HasColumnName("height");
        builder.Property(photo => photo.RenditionsBytes).HasColumnName("renditions_bytes");
        builder.Property(photo => photo.State).HasColumnName("state").HasConversion<string>()
            .HasMaxLength(MAX_STATE_LENGTH);
        builder.Property(photo => photo.Attempts).HasColumnName("attempts");
        builder.Property(photo => photo.NextAttemptAt).HasColumnName("next_attempt_at");
        builder.Property(photo => photo.LockedUntil).HasColumnName("locked_until");
        builder.Property(photo => photo.Failure).HasColumnName("failure").HasMaxLength(MAX_FAILURE_LENGTH);

        // Deleting a person must never delete their photos (FR-513), which is what Entity Framework does by default
        builder.HasOne<Member>().WithMany().HasForeignKey(photo => photo.UploaderId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(photo => new { photo.UploaderId, photo.CreatedAt })
            .HasDatabaseName("ix_photos_uploader_id_created_at");
        builder.HasIndex(photo => new { photo.State, photo.NextAttemptAt })
            .HasDatabaseName("ix_photos_state_next_attempt_at");
    }
}
