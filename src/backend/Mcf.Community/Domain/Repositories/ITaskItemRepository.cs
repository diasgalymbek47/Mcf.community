using Domain.Entities;
using Domain.Enums;

namespace Domain.Repositories;

public interface ITaskItemRepository
{
    Task<IReadOnlyList<TaskItem>> GetAllAsync(
        Guid? tagId = null,
        string? search = null,
        TaskItemStatus? status = null,
        CancellationToken cancellationToken = default);
    Task<TaskItem?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<TaskItem>> GetByStatusTrackedAsync(
        TaskItemStatus status,
        CancellationToken cancellationToken = default);
    Task<int> GetNextSortOrderAsync(TaskItemStatus status, CancellationToken cancellationToken = default);
    Task AddAsync(TaskItem task, CancellationToken cancellationToken = default);
    void Update(TaskItem task);
    void Remove(TaskItem task);
}
