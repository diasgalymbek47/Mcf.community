using Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class DocPageConfiguration : IEntityTypeConfiguration<DocPage>
{
    private static readonly Guid WelcomePageId = new("01900000-0000-7000-8000-000000000101");
    private static readonly DateTime SeedTimestamp = new(2026, 12, 13, 0, 0, 0, DateTimeKind.Utc);

    public void Configure(EntityTypeBuilder<DocPage> builder)
    {
        builder.ToTable("DocPages");

        builder.HasKey(p => p.Id);

        builder.Property(p => p.Id)
            .ValueGeneratedNever();

        builder.Property(p => p.Title)
            .IsRequired()
            .HasMaxLength(DocPage.MaxTitleLength);

        builder.Property(p => p.Content)
            .IsRequired()
            .HasMaxLength(DocPage.MaxContentLength);

        builder.Property(p => p.Icon)
            .HasMaxLength(DocPage.MaxIconLength);

        builder.Property(p => p.SortOrder)
            .IsRequired()
            .HasDefaultValue(0);

        builder.Property(p => p.CreatedAtUtc)
            .IsRequired();

        builder.Property(p => p.UpdatedAtUtc)
            .IsRequired();

        builder.HasOne<DocPage>()
            .WithMany()
            .HasForeignKey(p => p.ParentId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(p => new { p.ParentId, p.SortOrder });

        builder.HasData(new
        {
            Id = WelcomePageId,
            Title = "Добро пожаловать в MCF Community",
            Icon = "📘",
            ParentId = (Guid?)null,
            SortOrder = 0,
            CreatedAtUtc = SeedTimestamp,
            UpdatedAtUtc = SeedTimestamp,
            Content = """
                > [!INFO] Пространство документации проекта **MCF Community** в стиле Atlassian Confluence.

                ## Возможности раздела
                - Создавайте корневые и **вложенные подстраницы** в дереве слева
                - Используйте **Markdown**, блоки кода, таблицы, чеклисты и информационные панели
                - Нажимайте `Ctrl+S` во время редактирования для быстрой публикации

                ## Архитектура проекта
                | Слой | Назначение |
                | --- | --- |
                | `Domain` | Сущности, перечисления и контракты репозиториев |
                | `Application` | Use cases, валидация, `Ardalis.Result` |
                | `Infrastructure` | EF Core SQLite, миграции и файловое хранилище |
                | `Api` | FastEndpoints REST API + CORS |

                ## Быстрый старт
                - [x] Настроен DDD и SQLite
                - [x] Реализован CRUD тегов и задач с вложениями
                - [x] Добавлена Канбан-доска
                - [x] Подключена документация проекта
                """.Replace("\r\n", "\n")
        });
    }
}
