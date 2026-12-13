using Application.Tasks;
using Ardalis.Result;
using FastEndpoints;
using FluentValidation;

namespace Api.Endpoints.Tasks;

public sealed class UpdateTaskRequest
{
    public Guid Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? Status { get; set; }
    public DateTime? Deadline { get; set; }
    public List<Guid>? TagIds { get; set; }
}

public sealed class UpdateTaskValidator : Validator<UpdateTaskRequest>
{
    public UpdateTaskValidator()
    {
        RuleFor(x => x.Title)
            .NotEmpty().WithMessage("Task title is required.")
            .MaximumLength(200).WithMessage("Task title cannot exceed 200 characters.");

        RuleFor(x => x.Description)
            .MaximumLength(4000).WithMessage("Task description cannot exceed 4000 characters.");
    }
}

public sealed class UpdateTaskEndpoint(ITaskItemService taskService)
    : Endpoint<UpdateTaskRequest, TaskItemResponse>
{
    public override void Configure()
    {
        Put("/api/tasks/{Id:guid}");
        AllowAnonymous();
    }

    public override async Task HandleAsync(UpdateTaskRequest req, CancellationToken ct)
    {
        var input = new UpdateTaskInput(req.Title, req.Description, req.Deadline, req.TagIds, req.Status);
        var result = await taskService.UpdateAsync(req.Id, input, ct);

        if (!result.IsSuccess)
        {
            if (result.Status == ResultStatus.NotFound)
            {
                await Send.NotFoundAsync(ct);
                return;
            }

            foreach (var error in result.ValidationErrors)
                AddError(error.Identifier ?? "task", error.ErrorMessage);

            await Send.ErrorsAsync(StatusCodes.Status400BadRequest, ct);
            return;
        }

        await Send.OkAsync(TaskItemResponse.FromDto(result.Value), ct);
    }
}
