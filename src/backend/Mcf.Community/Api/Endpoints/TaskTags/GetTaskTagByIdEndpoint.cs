using Application.TaskTags;
using Ardalis.Result;
using FastEndpoints;

namespace Api.Endpoints.TaskTags;

public sealed class GetTaskTagByIdRequest
{
    public Guid Id { get; set; }
}

public sealed class GetTaskTagByIdEndpoint(ITaskTagService taskTagService)
    : Endpoint<GetTaskTagByIdRequest, TaskTagResponse>
{
    public override void Configure()
    {
        Get("/api/task-tags/{Id:guid}");
        AllowAnonymous();
    }

    public override async Task HandleAsync(GetTaskTagByIdRequest req, CancellationToken ct)
    {
        var result = await taskTagService.GetByIdAsync(req.Id, ct);
        if (!result.IsSuccess)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        await Send.OkAsync(TaskTagResponse.FromDto(result.Value), ct);
    }
}
