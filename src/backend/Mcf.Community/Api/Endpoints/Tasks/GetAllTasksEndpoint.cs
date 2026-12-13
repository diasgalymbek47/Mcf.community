using Application.Tasks;
using FastEndpoints;

namespace Api.Endpoints.Tasks;

public sealed class GetAllTasksRequest
{
    [QueryParam]
    public Guid? TagId { get; set; }

    [QueryParam]
    public string? Search { get; set; }

    [QueryParam]
    public string? Status { get; set; }
}

public sealed class GetAllTasksEndpoint(ITaskItemService taskService)
    : Endpoint<GetAllTasksRequest, IReadOnlyList<TaskItemResponse>>
{
    public override void Configure()
    {
        Get("/api/tasks");
        AllowAnonymous();
    }

    public override async Task HandleAsync(GetAllTasksRequest req, CancellationToken ct)
    {
        var tasks = await taskService.GetAllAsync(req.TagId, req.Search, req.Status, ct);
        var response = tasks.Select(TaskItemResponse.FromDto).ToList();
        await Send.OkAsync(response, ct);
    }
}
