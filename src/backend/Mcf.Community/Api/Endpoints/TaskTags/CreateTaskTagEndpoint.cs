using Application.TaskTags;
using Ardalis.Result;
using FastEndpoints;
using FluentValidation;

namespace Api.Endpoints.TaskTags;

public sealed class CreateTaskTagRequest
{
    public string Name { get; set; } = string.Empty;
}

public sealed class CreateTaskTagValidator : Validator<CreateTaskTagRequest>
{
    public CreateTaskTagValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tag name is required.")
            .MaximumLength(100).WithMessage("Tag name cannot exceed 100 characters.");
    }
}

public sealed class CreateTaskTagEndpoint(ITaskTagService taskTagService)
    : Endpoint<CreateTaskTagRequest, TaskTagResponse>
{
    public override void Configure()
    {
        Post("/api/task-tags");
        AllowAnonymous();
    }

    public override async Task HandleAsync(CreateTaskTagRequest req, CancellationToken ct)
    {
        var result = await taskTagService.CreateAsync(req.Name, ct);
        if (!result.IsSuccess)
        {
            if (result.Status == ResultStatus.Conflict)
            {
                AddError(r => r.Name, result.Errors.FirstOrDefault() ?? "TaskTag already exists.");
                await Send.ErrorsAsync(StatusCodes.Status409Conflict, ct);
                return;
            }

            foreach (var validationError in result.ValidationErrors)
                AddError(r => r.Name, validationError.ErrorMessage);

            await Send.ErrorsAsync(StatusCodes.Status400BadRequest, ct);
            return;
        }

        var response = TaskTagResponse.FromDto(result.Value);
        await Send.CreatedAtAsync<GetTaskTagByIdEndpoint>(
            new { response.Id },
            response,
            cancellation: ct);
    }
}
