using Application.Docs;
using FastEndpoints;

namespace Api.Endpoints.Docs;

public sealed class GetAllDocPagesRequest
{
    [QueryParam]
    public string? Search { get; set; }
}

public sealed class GetAllDocPagesEndpoint(IDocPageService docService)
    : Endpoint<GetAllDocPagesRequest, IReadOnlyList<DocPageResponse>>
{
    public override void Configure()
    {
        Get("/api/docs");
        AllowAnonymous();
    }

    public override async Task HandleAsync(GetAllDocPagesRequest req, CancellationToken ct)
    {
        var pages = await docService.GetAllAsync(req.Search, ct);
        await Send.OkAsync(pages.Select(DocPageResponse.FromDto).ToList(), ct);
    }
}
