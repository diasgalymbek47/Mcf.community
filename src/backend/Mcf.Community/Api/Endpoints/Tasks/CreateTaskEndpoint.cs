using Application.Tasks;
using FastEndpoints;
using FluentValidation;

namespace Api.Endpoints.Tasks;

public sealed class CreateTaskRequest
{
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? Status { get; set; }
    public DateTime? Deadline { get; set; }
    public List<Guid>? TagIds { get; set; }
}

public sealed class CreateTaskValidator : Validator<CreateTaskRequest>
{
    public CreateTaskValidator()
    {
        RuleFor(x => x.Title)
            .NotEmpty().WithMessage("Task title is required.")
            .MaximumLength(200).WithMessage("Task title cannot exceed 200 characters.");

        RuleFor(x => x.Description)
            .MaximumLength(4000).WithMessage("Task description cannot exceed 4000 characters.");
    }
}

public sealed class CreateTaskEndpoint(ITaskItemService taskService)
    : Endpoint<CreateTaskRequest, TaskItemResponse>
{
    public override void Configure()
    {
        Post("/api/tasks");
        AllowAnonymous();
    }

    public override async Task HandleAsync(CreateTaskRequest req, CancellationToken ct)
    {
        var input = new CreateTaskInput(req.Title, req.Description, req.Deadline, req.TagIds, req.Status);
        var result = await taskService.CreateAsync(input, ct);

        if (!result.IsSuccess)
        {
            foreach (var error in result.ValidationErrors)
                AddError(error.Identifier ?? "task", error.ErrorMessage);

            await Send.ErrorsAsync(StatusCodes.Status400BadRequest, ct);
            return;
        }

        var response = TaskItemResponse.FromDto(result.Value);
        await Send.CreatedAtAsync<GetTaskByIdEndpoint>(
            new { response.Id },
            response,
            cancellation: ct);
    }
}
