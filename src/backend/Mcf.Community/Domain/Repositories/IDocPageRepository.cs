using Domain.Common;
using Domain.Entities;

namespace Domain.Repositories;

public interface IDocPageRepository
{
    Task<PagedList<DocPage>> GetPagedAsync(
        DocPageQueryFilter filter,
        CancellationToken cancellationToken = default);
    Task<DocPage?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<bool> ExistsAsync(Guid id, CancellationToken cancellationToken = default);
    Task<int> GetNextSortOrderAsync(Guid? parentId, CancellationToken cancellationToken = default);
    Task<IReadOnlyDictionary<Guid, Guid?>> GetParentMapAsync(CancellationToken cancellationToken = default);
    Task AddAsync(DocPage page, CancellationToken cancellationToken = default);
    void Update(DocPage page);
    void Remove(DocPage page);
}
