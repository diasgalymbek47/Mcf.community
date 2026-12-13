using Application.TaskTags;
using Ardalis.Result;
using FastEndpoints;

namespace Api.Endpoints.TaskTags;

public sealed class DeleteTaskTagRequest
{
    public Guid Id { get; set; }
}

public sealed class DeleteTaskTagEndpoint(ITaskTagService taskTagService)
    : Endpoint<DeleteTaskTagRequest>
{
    public override void Configure()
    {
        Delete("/api/task-tags/{Id:guid}");
        AllowAnonymous();
    }

    public override async Task HandleAsync(DeleteTaskTagRequest req, CancellationToken ct)
    {
        var result = await taskTagService.DeleteAsync(req.Id, ct);
        if (!result.IsSuccess)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        await Send.NoContentAsync(ct);
    }
}
