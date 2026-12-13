using Application.Tasks;
using FastEndpoints;

namespace Api.Endpoints.Tasks;

public sealed class DeleteTaskRequest
{
    public Guid Id { get; set; }
}

public sealed class DeleteTaskEndpoint(ITaskItemService taskService)
    : Endpoint<DeleteTaskRequest>
{
    public override void Configure()
    {
        Delete("/api/tasks/{Id:guid}");
        AllowAnonymous();
    }

    public override async Task HandleAsync(DeleteTaskRequest req, CancellationToken ct)
    {
        var result = await taskService.DeleteAsync(req.Id, ct);
        if (!result.IsSuccess)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        await Send.NoContentAsync(ct);
    }
}
