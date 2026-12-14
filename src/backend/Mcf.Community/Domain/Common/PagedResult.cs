namespace Domain.Common;

public sealed record PagedList<T>(
    IReadOnlyList<T> Items,
    int TotalCount,
    int Page,
    int PageSize)
{
    public int TotalPages => PageSize <= 0 ? 0 : (int)Math.Ceiling(TotalCount / (double)PageSize);
    public bool HasPreviousPage => Page > 1;
    public bool HasNextPage => Page < TotalPages;
}

public static class PaginationDefaults
{
    public const int DefaultPage = 1;
    public const int DefaultPageSize = 20;
    public const int MaxPageSize = 500;

    public static (int Page, int PageSize) Normalize(
        int? page,
        int? pageSize,
        int defaultPageSize = DefaultPageSize,
        int maxPageSize = MaxPageSize)
    {
        var normalizedPage = page is > 0 ? page.Value : DefaultPage;
        var rawSize = pageSize is > 0 ? pageSize.Value : defaultPageSize;
        var normalizedSize = Math.Clamp(rawSize, 1, maxPageSize);
        return (normalizedPage, normalizedSize);
    }
}
