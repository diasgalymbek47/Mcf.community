using Api.Endpoints.Common;
using Application.TaskTags;
using FastEndpoints;

namespace Api.Endpoints.TaskTags;

public sealed class GetAllTaskTagsRequest
{
    [QueryParam]
    public int? Page { get; set; }

    [QueryParam]
    public int? PageSize { get; set; }

    [QueryParam]
    public string? Search { get; set; }

    [QueryParam]
    public string? NameStartsWith { get; set; }

    [QueryParam]
    public bool? OnlyUsed { get; set; }

    [QueryParam]
    public string? SortBy { get; set; }

    [QueryParam]
    public string? SortDir { get; set; }
}

public sealed class GetAllTaskTagsEndpoint(ITaskTagService taskTagService)
    : Endpoint<GetAllTaskTagsRequest, PagedResponse<TaskTagResponse>>
{
    public override void Configure()
    {
        Get("/api/task-tags");
        AllowAnonymous();
    }

    public override async Task HandleAsync(GetAllTaskTagsRequest req, CancellationToken ct)
    {
        var query = new TaskTagSearchQuery(
            req.Page,
            req.PageSize,
            req.Search,
            req.NameStartsWith,
            req.OnlyUsed,
            req.SortBy,
            req.SortDir);

        var paged = await taskTagService.GetPagedAsync(query, ct);
        var response = PagedResponse<TaskTagResponse>.FromPagedResult(paged, TaskTagResponse.FromDto);
        await Send.OkAsync(response, ct);
    }
}
