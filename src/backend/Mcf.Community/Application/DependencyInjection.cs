using Application.Docs;
using Application.Tasks;
using Application.TaskTags;
using Microsoft.Extensions.DependencyInjection;

namespace Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddScoped<ITaskTagService, TaskTagService>();
        services.AddScoped<ITaskItemService, TaskItemService>();
        services.AddScoped<IDocPageService, DocPageService>();
        return services;
    }
}
