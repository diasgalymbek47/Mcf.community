using Api.Endpoints.Common;
using Application.Tasks;
using FastEndpoints;

namespace Api.Endpoints.Tasks;

public sealed class GetAllTasksRequest
{
    [QueryParam]
    public int? Page { get; set; }

    [QueryParam]
    public int? PageSize { get; set; }

    [QueryParam]
    public string? Search { get; set; }

    [QueryParam]
    public string? Status { get; set; }

    [QueryParam]
    public Guid? TagId { get; set; }

    [QueryParam]
    public string? TagName { get; set; }

    [QueryParam]
    public DateTime? DeadlineFrom { get; set; }

    [QueryParam]
    public DateTime? DeadlineTo { get; set; }

    [QueryParam]
    public bool? OverdueOnly { get; set; }

    [QueryParam]
    public bool? HasAttachments { get; set; }

    [QueryParam]
    public DateTime? CreatedFrom { get; set; }

    [QueryParam]
    public DateTime? CreatedTo { get; set; }

    [QueryParam]
    public string? SortBy { get; set; }

    [QueryParam]
    public string? SortDir { get; set; }
}

public sealed class GetAllTasksEndpoint(ITaskItemService taskService)
    : Endpoint<GetAllTasksRequest, PagedResponse<TaskItemResponse>>
{
    public override void Configure()
    {
        Get("/api/tasks");
        AllowAnonymous();
    }

    public override async Task HandleAsync(GetAllTasksRequest req, CancellationToken ct)
    {
        var query = new TaskSearchQuery(
            req.Page,
            req.PageSize,
            req.Search,
            req.Status,
            req.TagId,
            req.TagName,
            req.DeadlineFrom,
            req.DeadlineTo,
            req.OverdueOnly,
            req.HasAttachments,
            req.CreatedFrom,
            req.CreatedTo,
            req.SortBy,
            req.SortDir);

        var paged = await taskService.GetPagedAsync(query, ct);
        var response = PagedResponse<TaskItemResponse>.FromPagedResult(paged, TaskItemResponse.FromDto);
        await Send.OkAsync(response, ct);
    }
}
