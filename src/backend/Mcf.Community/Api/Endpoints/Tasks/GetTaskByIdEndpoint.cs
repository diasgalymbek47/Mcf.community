using Application.Tasks;
using FastEndpoints;

namespace Api.Endpoints.Tasks;

public sealed class GetTaskByIdRequest
{
    public Guid Id { get; set; }
}

public sealed class GetTaskByIdEndpoint(ITaskItemService taskService)
    : Endpoint<GetTaskByIdRequest, TaskItemResponse>
{
    public override void Configure()
    {
        Get("/api/tasks/{Id:guid}");
        AllowAnonymous();
    }

    public override async Task HandleAsync(GetTaskByIdRequest req, CancellationToken ct)
    {
        var result = await taskService.GetByIdAsync(req.Id, ct);
        if (!result.IsSuccess)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        await Send.OkAsync(TaskItemResponse.FromDto(result.Value), ct);
    }
}
