using Application.Docs;
using Ardalis.Result;
using FastEndpoints;
using FluentValidation;

namespace Api.Endpoints.Docs;

public sealed class UpdateDocPageRequest
{
    public Guid Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Content { get; set; }
    public string? Icon { get; set; }
    public Guid? ParentId { get; set; }
}

public sealed class UpdateDocPageValidator : Validator<UpdateDocPageRequest>
{
    public UpdateDocPageValidator()
    {
        RuleFor(x => x.Title)
            .NotEmpty().WithMessage("Page title is required.")
            .MaximumLength(200).WithMessage("Page title cannot exceed 200 characters.");

        RuleFor(x => x.Content)
            .MaximumLength(100_000).WithMessage("Page content cannot exceed 100000 characters.");
    }
}

public sealed class UpdateDocPageEndpoint(IDocPageService docService)
    : Endpoint<UpdateDocPageRequest, DocPageResponse>
{
    public override void Configure()
    {
        Put("/api/docs/{Id:guid}");
        AllowAnonymous();
    }

    public override async Task HandleAsync(UpdateDocPageRequest req, CancellationToken ct)
    {
        var input = new UpdateDocPageInput(req.Title, req.Content, req.Icon, req.ParentId);
        var result = await docService.UpdateAsync(req.Id, input, ct);

        if (!result.IsSuccess)
        {
            if (result.Status == ResultStatus.NotFound)
            {
                await Send.NotFoundAsync(ct);
                return;
            }

            foreach (var error in result.ValidationErrors)
                AddError(error.Identifier ?? "doc", error.ErrorMessage);

            await Send.ErrorsAsync(StatusCodes.Status400BadRequest, ct);
            return;
        }

        await Send.OkAsync(DocPageResponse.FromDto(result.Value), ct);
    }
}
