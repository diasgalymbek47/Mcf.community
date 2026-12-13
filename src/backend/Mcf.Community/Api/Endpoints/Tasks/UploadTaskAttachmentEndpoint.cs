using Application.Tasks;
using Ardalis.Result;
using FastEndpoints;

namespace Api.Endpoints.Tasks;

public sealed class UploadTaskAttachmentRequest
{
    public Guid TaskId { get; set; }
    public IFormFile? File { get; set; }
}

public sealed class UploadTaskAttachmentEndpoint(ITaskItemService taskService)
    : Endpoint<UploadTaskAttachmentRequest, TaskAttachmentResponse>
{
    public override void Configure()
    {
        Post("/api/tasks/{TaskId:guid}/attachments");
        AllowAnonymous();
        AllowFileUploads();
    }

    public override async Task HandleAsync(UploadTaskAttachmentRequest req, CancellationToken ct)
    {
        var file = req.File ?? Files.FirstOrDefault();
        if (file is null || file.Length == 0)
        {
            AddError("file", "File is required and cannot be empty.");
            await Send.ErrorsAsync(StatusCodes.Status400BadRequest, ct);
            return;
        }

        await using var stream = file.OpenReadStream();
        var input = new UploadAttachmentInput(
            stream,
            file.FileName,
            string.IsNullOrWhiteSpace(file.ContentType) ? "application/octet-stream" : file.ContentType,
            file.Length);

        var result = await taskService.AddAttachmentAsync(req.TaskId, input, ct);
        if (!result.IsSuccess)
        {
            if (result.Status == ResultStatus.NotFound)
            {
                await Send.NotFoundAsync(ct);
                return;
            }

            foreach (var error in result.ValidationErrors)
                AddError(error.Identifier ?? "file", error.ErrorMessage);

            await Send.ErrorsAsync(StatusCodes.Status400BadRequest, ct);
            return;
        }

        var response = TaskAttachmentResponse.FromDto(req.TaskId, result.Value);
        await Send.CreatedAtAsync<DownloadTaskAttachmentEndpoint>(
            new { req.TaskId, AttachmentId = response.Id },
            response,
            cancellation: ct);
    }
}
