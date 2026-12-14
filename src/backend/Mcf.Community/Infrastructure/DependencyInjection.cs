using Application.Abstractions;
using Application.Settings;
using Domain.Repositories;
using Infrastructure.Persistence;
using Infrastructure.Persistence.Repositories;
using Infrastructure.Settings;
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
        var settingsProvider = new FileRuntimeSettingsProvider(configuration, contentRootPath);
        services.AddSingleton<IRuntimeSettingsProvider>(settingsProvider);

        services.AddDbContext<AppDbContext>((sp, options) =>
        {
            var provider = sp.GetRequiredService<IRuntimeSettingsProvider>();
            var connectionString = provider.Current.Database.ConnectionString;
            var resolvedConnectionString = ResolveSqliteConnectionString(connectionString, provider.BaseDirectory);

            options.UseSqlite(
                resolvedConnectionString,
                sqliteOptions => sqliteOptions.MigrationsAssembly(typeof(AppDbContext).Assembly.FullName));
        });

        services.AddScoped<IUnitOfWork>(sp => sp.GetRequiredService<AppDbContext>());
        services.AddScoped<ITaskTagRepository, TaskTagRepository>();
        services.AddScoped<ITaskItemRepository, TaskItemRepository>();
        services.AddScoped<IDocPageRepository, DocPageRepository>();
        services.AddSingleton<IFileStorage, LocalFileStorage>();

        return services;
    }

    public static async Task ApplyDatabaseMigrationsAsync(
        this IServiceProvider serviceProvider,
        CancellationToken cancellationToken = default)
    {
        await using var scope = serviceProvider.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await dbContext.Database.MigrateAsync(cancellationToken);
    }

    private static string ResolveSqliteConnectionString(string connectionString, string? baseDirectory)
    {
        var builder = new SqliteConnectionStringBuilder(connectionString);

        if (string.IsNullOrWhiteSpace(builder.DataSource) ||
            builder.DataSource.Equals(":memory:", StringComparison.OrdinalIgnoreCase))
        {
            return builder.ToString();
        }

        var expandedDataSource = Environment.ExpandEnvironmentVariables(builder.DataSource);
        var dbPath = Path.IsPathRooted(expandedDataSource)
            ? Path.GetFullPath(expandedDataSource)
            : Path.GetFullPath(expandedDataSource, baseDirectory ?? Directory.GetCurrentDirectory());

        var directory = Path.GetDirectoryName(dbPath);
        if (!string.IsNullOrEmpty(directory))
        {
            Directory.CreateDirectory(directory);
        }

        builder.DataSource = dbPath;
        return builder.ToString();
    }
}
