using Application.TaskTags;
using Ardalis.Result;
using FastEndpoints;
using FluentValidation;

namespace Api.Endpoints.TaskTags;

public sealed class UpdateTaskTagRequest
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
}

public sealed class UpdateTaskTagValidator : Validator<UpdateTaskTagRequest>
{
    public UpdateTaskTagValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tag name is required.")
            .MaximumLength(100).WithMessage("Tag name cannot exceed 100 characters.");
    }
}

public sealed class UpdateTaskTagEndpoint(ITaskTagService taskTagService)
    : Endpoint<UpdateTaskTagRequest, TaskTagResponse>
{
    public override void Configure()
    {
        Put("/api/task-tags/{Id:guid}");
        AllowAnonymous();
    }

    public override async Task HandleAsync(UpdateTaskTagRequest req, CancellationToken ct)
    {
        var result = await taskTagService.UpdateAsync(req.Id, req.Name, ct);
        if (!result.IsSuccess)
        {
            if (result.Status == ResultStatus.NotFound)
            {
                await Send.NotFoundAsync(ct);
                return;
            }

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

        await Send.OkAsync(TaskTagResponse.FromDto(result.Value), ct);
    }
}
