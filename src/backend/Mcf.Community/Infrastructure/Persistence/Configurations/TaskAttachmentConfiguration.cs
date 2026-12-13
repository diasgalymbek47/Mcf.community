using Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class TaskAttachmentConfiguration : IEntityTypeConfiguration<TaskAttachment>
{
    public void Configure(EntityTypeBuilder<TaskAttachment> builder)
    {
        builder.ToTable("TaskAttachments");

        builder.HasKey(a => a.Id);

        builder.Property(a => a.Id)
            .ValueGeneratedNever();

        builder.Property(a => a.TaskItemId)
            .IsRequired();

        builder.Property(a => a.FileName)
            .IsRequired()
            .HasMaxLength(TaskAttachment.MaxFileNameLength);

        builder.Property(a => a.StoredFileName)
            .IsRequired()
            .HasMaxLength(TaskAttachment.MaxFileNameLength);

        builder.Property(a => a.ContentType)
            .IsRequired()
            .HasMaxLength(TaskAttachment.MaxContentTypeLength);

        builder.Property(a => a.SizeBytes)
            .IsRequired();

        builder.Property(a => a.UploadedAtUtc)
            .IsRequired();

        builder.HasIndex(a => a.TaskItemId);
        builder.HasIndex(a => a.StoredFileName)
            .IsUnique();
    }
}
