using Application.Tasks;
using FastEndpoints;

namespace Api.Endpoints.Tasks;

public sealed class DeleteTaskAttachmentRequest
{
    public Guid TaskId { get; set; }
    public Guid AttachmentId { get; set; }
}

public sealed class DeleteTaskAttachmentEndpoint(ITaskItemService taskService)
    : Endpoint<DeleteTaskAttachmentRequest>
{
    public override void Configure()
    {
        Delete("/api/tasks/{TaskId:guid}/attachments/{AttachmentId:guid}");
        AllowAnonymous();
    }

    public override async Task HandleAsync(DeleteTaskAttachmentRequest req, CancellationToken ct)
    {
        var result = await taskService.DeleteAttachmentAsync(req.TaskId, req.AttachmentId, ct);
        if (!result.IsSuccess)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        await Send.NoContentAsync(ct);
    }
}
