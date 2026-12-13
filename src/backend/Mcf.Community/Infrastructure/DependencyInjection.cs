using Application.Abstractions;
using Domain.Repositories;
using Infrastructure.Persistence;
using Infrastructure.Persistence.Repositories;
using Infrastructure.Storage;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration,
        string? contentRootPath = null)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("Connection string 'DefaultConnection' not found.");

        var resolvedConnectionString = ResolveSqliteConnectionString(connectionString, contentRootPath);

        services.AddDbContext<AppDbContext>(options =>
            options.UseSqlite(
                resolvedConnectionString,
                sqliteOptions => sqliteOptions.MigrationsAssembly(typeof(AppDbContext).Assembly.FullName)));

        services.AddScoped<IUnitOfWork>(sp => sp.GetRequiredService<AppDbContext>());
        services.AddScoped<ITaskTagRepository, TaskTagRepository>();
        services.AddScoped<ITaskItemRepository, TaskItemRepository>();
        services.AddScoped<IDocPageRepository, DocPageRepository>();

        var configuredAttachmentsPath = configuration["Storage:AttachmentsPath"] ?? "../../../../../DB/Attachments";
        var attachmentsRootPath = Path.IsPathRooted(configuredAttachmentsPath)
            ? configuredAttachmentsPath
            : Path.GetFullPath(configuredAttachmentsPath, contentRootPath ?? Directory.GetCurrentDirectory());

        services.AddSingleton<IFileStorage>(new LocalFileStorage(attachmentsRootPath));

        return services;
    }

    private static string ResolveSqliteConnectionString(string connectionString, string? contentRootPath)
    {
        var builder = new SqliteConnectionStringBuilder(connectionString);

        if (string.IsNullOrWhiteSpace(builder.DataSource) ||
            builder.DataSource.Equals(":memory:", StringComparison.OrdinalIgnoreCase))
        {
            return builder.ToString();
        }

        var dbPath = Path.IsPathRooted(builder.DataSource)
            ? builder.DataSource
            : Path.GetFullPath(builder.DataSource, contentRootPath ?? Directory.GetCurrentDirectory());

        var directory = Path.GetDirectoryName(dbPath);
        if (!string.IsNullOrEmpty(directory))
        {
            Directory.CreateDirectory(directory);
        }

        builder.DataSource = dbPath;
        return builder.ToString();
    }
}
