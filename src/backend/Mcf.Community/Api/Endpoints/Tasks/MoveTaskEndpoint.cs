using Application.Tasks;
using Ardalis.Result;
using FastEndpoints;
using FluentValidation;

namespace Api.Endpoints.Tasks;

public sealed class MoveTaskRequest
{
    public Guid Id { get; set; }
    public string Status { get; set; } = string.Empty;
    public int SortOrder { get; set; }
}

public sealed class MoveTaskValidator : Validator<MoveTaskRequest>
{
    public MoveTaskValidator()
    {
        RuleFor(x => x.Status)
            .NotEmpty().WithMessage("Status is required.");

        RuleFor(x => x.SortOrder)
            .GreaterThanOrEqualTo(0).WithMessage("SortOrder cannot be negative.");
    }
}

public sealed class MoveTaskEndpoint(ITaskItemService taskService)
    : Endpoint<MoveTaskRequest, TaskItemResponse>
{
    public override void Configure()
    {
        Patch("/api/tasks/{Id:guid}/move");
        AllowAnonymous();
    }

    public override async Task HandleAsync(MoveTaskRequest req, CancellationToken ct)
    {
        var result = await taskService.MoveAsync(req.Id, new MoveTaskInput(req.Status, req.SortOrder), ct);
        if (!result.IsSuccess)
        {
            if (result.Status == ResultStatus.NotFound)
            {
                await Send.NotFoundAsync(ct);
                return;
            }

            foreach (var error in result.ValidationErrors)
                AddError(error.Identifier ?? "move", error.ErrorMessage);

            await Send.ErrorsAsync(StatusCodes.Status400BadRequest, ct);
            return;
        }

        await Send.OkAsync(TaskItemResponse.FromDto(result.Value), ct);
    }
}
