using Api.Endpoints.Common;
using Application.Docs;
using FastEndpoints;

namespace Api.Endpoints.Docs;

public sealed class GetAllDocPagesRequest
{
    [QueryParam]
    public int? Page { get; set; }

    [QueryParam]
    public int? PageSize { get; set; }

    [QueryParam]
    public string? Search { get; set; }

    [QueryParam]
    public Guid? ParentId { get; set; }

    [QueryParam]
    public bool? RootOnly { get; set; }

    [QueryParam]
    public string? Icon { get; set; }

    [QueryParam]
    public DateTime? CreatedFrom { get; set; }

    [QueryParam]
    public DateTime? CreatedTo { get; set; }

    [QueryParam]
    public DateTime? UpdatedFrom { get; set; }

    [QueryParam]
    public DateTime? UpdatedTo { get; set; }

    [QueryParam]
    public string? SortBy { get; set; }

    [QueryParam]
    public string? SortDir { get; set; }
}

public sealed class GetAllDocPagesEndpoint(IDocPageService docService)
    : Endpoint<GetAllDocPagesRequest, PagedResponse<DocPageResponse>>
{
    public override void Configure()
    {
        Get("/api/docs");
        AllowAnonymous();
    }

    public override async Task HandleAsync(GetAllDocPagesRequest req, CancellationToken ct)
    {
        var query = new DocPageSearchQuery(
            req.Page,
            req.PageSize,
            req.Search,
            req.ParentId,
            req.RootOnly,
            req.Icon,
            req.CreatedFrom,
            req.CreatedTo,
            req.UpdatedFrom,
            req.UpdatedTo,
            req.SortBy,
            req.SortDir);

        var paged = await docService.GetPagedAsync(query, ct);
        var response = PagedResponse<DocPageResponse>.FromPagedResult(paged, DocPageResponse.FromDto);
        await Send.OkAsync(response, ct);
    }
}
