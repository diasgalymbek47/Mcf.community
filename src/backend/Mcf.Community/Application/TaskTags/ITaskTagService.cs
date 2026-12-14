using Ardalis.Result;
using Domain.Common;

namespace Application.TaskTags;

public sealed record TaskTagSearchQuery(
    int? Page = null,
    int? PageSize = null,
    string? Search = null,
    string? NameStartsWith = null,
    bool? OnlyUsed = null,
    string? SortBy = null,
    string? SortDir = null);

public interface ITaskTagService
{
    Task<PagedList<TaskTagDto>> GetPagedAsync(
        TaskTagSearchQuery query,
        CancellationToken cancellationToken = default);
    Task<Result<TaskTagDto>> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Result<TaskTagDto>> CreateAsync(string name, CancellationToken cancellationToken = default);
    Task<Result<TaskTagDto>> UpdateAsync(Guid id, string name, CancellationToken cancellationToken = default);
    Task<Result> DeleteAsync(Guid id, CancellationToken cancellationToken = default);
}
