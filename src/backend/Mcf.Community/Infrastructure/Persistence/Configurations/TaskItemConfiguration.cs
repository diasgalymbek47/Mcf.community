using Domain.Entities;
using Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class TaskItemConfiguration : IEntityTypeConfiguration<TaskItem>
{
    public void Configure(EntityTypeBuilder<TaskItem> builder)
    {
        builder.ToTable("Tasks");

        builder.HasKey(t => t.Id);

        builder.Property(t => t.Id)
            .ValueGeneratedNever();

        builder.Property(t => t.Title)
            .IsRequired()
            .HasMaxLength(TaskItem.MaxTitleLength);

        builder.Property(t => t.Description)
            .HasMaxLength(TaskItem.MaxDescriptionLength);

        builder.Property(t => t.Status)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(30)
            .HasDefaultValue(TaskItemStatus.Todo);

        builder.Property(t => t.SortOrder)
            .IsRequired()
            .HasDefaultValue(0);

        builder.Property(t => t.Deadline);

        builder.Property(t => t.CreatedAtUtc)
            .IsRequired();

        builder.Property(t => t.UpdatedAtUtc)
            .IsRequired();

        builder.HasIndex(t => new { t.Status, t.SortOrder });

        builder.HasMany(t => t.Tags)
            .WithMany()
            .UsingEntity("TaskItemTags");

        builder.Navigation(t => t.Tags)
            .UsePropertyAccessMode(PropertyAccessMode.Field);

        builder.HasMany(t => t.Attachments)
            .WithOne()
            .HasForeignKey(a => a.TaskItemId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Navigation(t => t.Attachments)
            .UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}
