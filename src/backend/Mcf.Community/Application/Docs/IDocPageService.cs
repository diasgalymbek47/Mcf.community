using Ardalis.Result;
using Domain.Common;

namespace Application.Docs;

public sealed record DocPageSearchQuery(
    int? Page = null,
    int? PageSize = null,
    string? Search = null,
    Guid? ParentId = null,
    bool? RootOnly = null,
    string? Icon = null,
    DateTime? CreatedFrom = null,
    DateTime? CreatedTo = null,
    DateTime? UpdatedFrom = null,
    DateTime? UpdatedTo = null,
    string? SortBy = null,
    string? SortDir = null);

public interface IDocPageService
{
    Task<PagedList<DocPageDto>> GetPagedAsync(
        DocPageSearchQuery query,
        CancellationToken cancellationToken = default);
    Task<Result<DocPageDto>> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Result<DocPageDto>> CreateAsync(CreateDocPageInput input, CancellationToken cancellationToken = default);
    Task<Result<DocPageDto>> UpdateAsync(Guid id, UpdateDocPageInput input, CancellationToken cancellationToken = default);
    Task<Result> DeleteAsync(Guid id, CancellationToken cancellationToken = default);
}
