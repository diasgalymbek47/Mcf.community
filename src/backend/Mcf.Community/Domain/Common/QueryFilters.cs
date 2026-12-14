using Domain.Enums;

namespace Domain.Common;

public sealed record TaskItemQueryFilter
{
    public int Page { get; init; } = PaginationDefaults.DefaultPage;
    public int PageSize { get; init; } = PaginationDefaults.DefaultPageSize;
    public string? Search { get; init; }
    public TaskItemStatus? Status { get; init; }
    public Guid? TagId { get; init; }
    public string? TagName { get; init; }
    public DateTime? DeadlineFrom { get; init; }
    public DateTime? DeadlineTo { get; init; }
    public bool? OverdueOnly { get; init; }
    public bool? HasAttachments { get; init; }
    public DateTime? CreatedFrom { get; init; }
    public DateTime? CreatedTo { get; init; }
    public string? SortBy { get; init; }
    public string? SortDir { get; init; }
}

public sealed record TaskTagQueryFilter
{
    public int Page { get; init; } = PaginationDefaults.DefaultPage;
    public int PageSize { get; init; } = PaginationDefaults.DefaultPageSize;
    public string? Search { get; init; }
    public string? NameStartsWith { get; init; }
    public bool? OnlyUsed { get; init; }
    public string? SortBy { get; init; }
    public string? SortDir { get; init; }
}

public sealed record DocPageQueryFilter
{
    public int Page { get; init; } = PaginationDefaults.DefaultPage;
    public int PageSize { get; init; } = PaginationDefaults.DefaultPageSize;
    public string? Search { get; init; }
    public Guid? ParentId { get; init; }
    public bool? RootOnly { get; init; }
    public string? Icon { get; init; }
    public DateTime? CreatedFrom { get; init; }
    public DateTime? CreatedTo { get; init; }
    public DateTime? UpdatedFrom { get; init; }
    public DateTime? UpdatedTo { get; init; }
    public string? SortBy { get; init; }
    public string? SortDir { get; init; }
}
