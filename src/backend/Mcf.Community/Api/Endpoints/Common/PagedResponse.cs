using Domain.Common;

namespace Api.Endpoints.Common;

public sealed record PagedResponse<T>(
    IReadOnlyList<T> Items,
    int TotalCount,
    int Page,
    int PageSize,
    int TotalPages,
    bool HasPreviousPage,
    bool HasNextPage)
{
    public static PagedResponse<TOut> FromPagedResult<TIn, TOut>(
        PagedList<TIn> result,
        Func<TIn, TOut> selector) =>
        new(
            result.Items.Select(selector).ToList(),
            result.TotalCount,
            result.Page,
            result.PageSize,
            result.TotalPages,
            result.HasPreviousPage,
            result.HasNextPage);
}
