using Application.Docs;
using FastEndpoints;
using FluentValidation;

namespace Api.Endpoints.Docs;

public sealed class CreateDocPageRequest
{
    public string Title { get; set; } = string.Empty;
    public string? Content { get; set; }
    public string? Icon { get; set; }
    public Guid? ParentId { get; set; }
}

public sealed class CreateDocPageValidator : Validator<CreateDocPageRequest>
{
    public CreateDocPageValidator()
    {
        RuleFor(x => x.Title)
            .NotEmpty().WithMessage("Page title is required.")
            .MaximumLength(200).WithMessage("Page title cannot exceed 200 characters.");

        RuleFor(x => x.Content)
            .MaximumLength(100_000).WithMessage("Page content cannot exceed 100000 characters.");
    }
}

public sealed class CreateDocPageEndpoint(IDocPageService docService)
    : Endpoint<CreateDocPageRequest, DocPageResponse>
{
    public override void Configure()
    {
        Post("/api/docs");
        AllowAnonymous();
    }

    public override async Task HandleAsync(CreateDocPageRequest req, CancellationToken ct)
    {
        var input = new CreateDocPageInput(req.Title, req.Content, req.Icon, req.ParentId);
        var result = await docService.CreateAsync(input, ct);

        if (!result.IsSuccess)
        {
            foreach (var error in result.ValidationErrors)
                AddError(error.Identifier ?? "doc", error.ErrorMessage);

            await Send.ErrorsAsync(StatusCodes.Status400BadRequest, ct);
            return;
        }

        var response = DocPageResponse.FromDto(result.Value);
        await Send.CreatedAtAsync<GetDocPageByIdEndpoint>(
            new { response.Id },
            response,
            cancellation: ct);
    }
}
