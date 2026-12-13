using Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class TaskTagConfiguration : IEntityTypeConfiguration<TaskTag>
{
    private static readonly Guid FeatureTagId = new("01900000-0000-7000-8000-000000000001");
    private static readonly Guid BugTagId = new("01900000-0000-7000-8000-000000000002");

    public void Configure(EntityTypeBuilder<TaskTag> builder)
    {
        builder.ToTable("TaskTags");

        builder.HasKey(t => t.Id);

        builder.Property(t => t.Name)
            .IsRequired()
            .HasMaxLength(TaskTag.MaxNameLength)
            .UseCollation("NOCASE");

        builder.HasIndex(t => t.Name)
            .IsUnique();

        builder.HasData(
            new { Id = FeatureTagId, Name = "Feature" },
            new { Id = BugTagId, Name = "Bug" });
    }
}
