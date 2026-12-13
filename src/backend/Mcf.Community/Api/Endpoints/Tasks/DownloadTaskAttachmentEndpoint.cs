using Application.Tasks;
using FastEndpoints;

namespace Api.Endpoints.Tasks;

public sealed class DownloadTaskAttachmentRequest
{
    public Guid TaskId { get; set; }
    public Guid AttachmentId { get; set; }

    [QueryParam]
    public bool Download { get; set; }
}

public sealed class DownloadTaskAttachmentEndpoint(ITaskItemService taskService)
    : Endpoint<DownloadTaskAttachmentRequest>
{
    public override void Configure()
    {
        Get("/api/tasks/{TaskId:guid}/attachments/{AttachmentId:guid}");
        AllowAnonymous();
    }

    public override async Task HandleAsync(DownloadTaskAttachmentRequest req, CancellationToken ct)
    {
        var result = await taskService.GetAttachmentContentAsync(req.TaskId, req.AttachmentId, ct);
        if (!result.IsSuccess)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        var attachment = result.Value;
        await using var stream = attachment.Content;

        await Send.StreamAsync(
            stream: stream,
            fileName: req.Download ? attachment.FileName : null,
            fileLengthBytes: stream.CanSeek ? stream.Length : null,
            contentType: attachment.ContentType,
            enableRangeProcessing: true,
            cancellation: ct);
    }
}
