using Application.TaskTags;
using FastEndpoints;

namespace Api.Endpoints.TaskTags;

public sealed class GetAllTaskTagsEndpoint(ITaskTagService taskTagService)
    : EndpointWithoutRequest<IReadOnlyList<TaskTagResponse>>
{
    public override void Configure()
    {
        Get("/api/task-tags");
        AllowAnonymous();
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var tags = await taskTagService.GetAllAsync(ct);
        var response = tags.Select(TaskTagResponse.FromDto).ToList();
        await Send.OkAsync(response, ct);
    }
}
