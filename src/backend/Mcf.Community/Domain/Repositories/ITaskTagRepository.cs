using Domain.Common;
using Domain.Entities;

namespace Domain.Repositories;

public interface ITaskTagRepository
{
    Task<PagedList<TaskTag>> GetPagedAsync(
        TaskTagQueryFilter filter,
        CancellationToken cancellationToken = default);
    Task<TaskTag?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<TaskTag>> GetByIdsAsync(IEnumerable<Guid> ids, CancellationToken cancellationToken = default);
    Task<bool> ExistsByNameAsync(string name, Guid? excludeId = null, CancellationToken cancellationToken = default);
    Task AddAsync(TaskTag tag, CancellationToken cancellationToken = default);
    void Update(TaskTag tag);
    void Remove(TaskTag tag);
}
