using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddDocPages : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "DocPages",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    Title = table.Column<string>(type: "TEXT", maxLength: 200, nullable: false),
                    Content = table.Column<string>(type: "TEXT", maxLength: 100000, nullable: false),
                    Icon = table.Column<string>(type: "TEXT", maxLength: 16, nullable: true),
                    ParentId = table.Column<Guid>(type: "TEXT", nullable: true),
                    SortOrder = table.Column<int>(type: "INTEGER", nullable: false, defaultValue: 0),
                    CreatedAtUtc = table.Column<DateTime>(type: "TEXT", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DocPages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DocPages_DocPages_ParentId",
                        column: x => x.ParentId,
                        principalTable: "DocPages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.InsertData(
                table: "DocPages",
                columns: new[] { "Id", "Content", "CreatedAtUtc", "Icon", "ParentId", "Title", "UpdatedAtUtc" },
                values: new object[] { new Guid("01900000-0000-7000-8000-000000000101"), "> [!INFO] Пространство документации проекта **MCF Community** в стиле Atlassian Confluence.\n\n## Возможности раздела\n- Создавайте корневые и **вложенные подстраницы** в дереве слева\n- Используйте **Markdown**, блоки кода, таблицы, чеклисты и информационные панели\n- Нажимайте `Ctrl+S` во время редактирования для быстрой публикации\n\n## Архитектура проекта\n| Слой | Назначение |\n| --- | --- |\n| `Domain` | Сущности, перечисления и контракты репозиториев |\n| `Application` | Use cases, валидация, `Ardalis.Result` |\n| `Infrastructure` | EF Core SQLite, миграции и файловое хранилище |\n| `Api` | FastEndpoints REST API + CORS |\n\n## Быстрый старт\n- [x] Настроен DDD и SQLite\n- [x] Реализован CRUD тегов и задач с вложениями\n- [x] Добавлена Канбан-доска\n- [x] Подключена документация проекта", new DateTime(2026, 12, 13, 0, 0, 0, 0, DateTimeKind.Utc), "📘", null, "Добро пожаловать в MCF Community", new DateTime(2026, 12, 13, 0, 0, 0, 0, DateTimeKind.Utc) });

            migrationBuilder.CreateIndex(
                name: "IX_DocPages_ParentId_SortOrder",
                table: "DocPages",
                columns: new[] { "ParentId", "SortOrder" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DocPages");
        }
    }
}
