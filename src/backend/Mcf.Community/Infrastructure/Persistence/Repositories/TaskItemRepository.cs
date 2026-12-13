using Domain.Entities;
using Domain.Enums;
using Domain.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence.Repositories;

public sealed class TaskItemRepository(AppDbContext dbContext) : ITaskItemRepository
{
    public async Task<IReadOnlyList<TaskItem>> GetAllAsync(
        Guid? tagId = null,
        string? search = null,
        TaskItemStatus? status = null,
        CancellationToken cancellationToken = default)
    {
        IQueryable<TaskItem> query = dbContext.Tasks
            .AsNoTracking()
            .AsSplitQuery()
            .Include(t => t.Tags)
            .Include(t => t.Attachments);

        if (status.HasValue)
        {
            query = query.Where(t => t.Status == status.Value);
        }

        if (tagId.HasValue)
        {
            query = query.Where(t => t.Tags.Any(tag => tag.Id == tagId.Value));
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var pattern = $"%{search.Trim()}%";
            query = query.Where(t =>
                EF.Functions.Like(t.Title, pattern) ||
                (t.Description != null && EF.Functions.Like(t.Description, pattern)));
        }

        return await query
            .OrderBy(t => t.SortOrder)
            .ThenByDescending(t => t.CreatedAtUtc)
            .ToListAsync(cancellationToken);
    }

    public async Task<TaskItem?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return await dbContext.Tasks
            .AsSplitQuery()
            .Include(t => t.Tags)
            .Include(t => t.Attachments)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken);
    }

    public async Task<IReadOnlyList<TaskItem>> GetByStatusTrackedAsync(
        TaskItemStatus status,
        CancellationToken cancellationToken = default)
    {
        return await dbContext.Tasks
            .Where(t => t.Status == status)
            .OrderBy(t => t.SortOrder)
            .ThenByDescending(t => t.CreatedAtUtc)
            .ToListAsync(cancellationToken);
    }

    public async Task<int> GetNextSortOrderAsync(
        TaskItemStatus status,
        CancellationToken cancellationToken = default)
    {
        var maxOrder = await dbContext.Tasks
            .Where(t => t.Status == status)
            .Select(t => (int?)t.SortOrder)
            .MaxAsync(cancellationToken);

        return maxOrder.HasValue ? maxOrder.Value + 1 : 0;
    }

    public async Task AddAsync(TaskItem task, CancellationToken cancellationToken = default)
    {
        await dbContext.Tasks.AddAsync(task, cancellationToken);
    }

    public void Update(TaskItem task)
    {
        dbContext.Tasks.Update(task);
    }

    public void Remove(TaskItem task)
    {
        dbContext.Tasks.Remove(task);
    }
}
