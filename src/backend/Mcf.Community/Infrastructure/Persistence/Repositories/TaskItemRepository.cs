using Domain.Common;
using Domain.Entities;
using Domain.Enums;
using Domain.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence.Repositories;

public sealed class TaskItemRepository(AppDbContext dbContext) : ITaskItemRepository
{
    public async Task<PagedList<TaskItem>> GetPagedAsync(
        TaskItemQueryFilter filter,
        CancellationToken cancellationToken = default)
    {
        var (page, pageSize) = PaginationDefaults.Normalize(filter.Page, filter.PageSize);

        IQueryable<TaskItem> query = dbContext.Tasks.AsNoTracking();

        if (filter.Status.HasValue)
        {
            query = query.Where(t => t.Status == filter.Status.Value);
        }

        if (filter.TagId.HasValue)
        {
            query = query.Where(t => t.Tags.Any(tag => tag.Id == filter.TagId.Value));
        }

        if (!string.IsNullOrWhiteSpace(filter.TagName))
        {
            var tagPattern = $"%{filter.TagName.Trim()}%";
            query = query.Where(t => t.Tags.Any(tag => EF.Functions.Like(tag.Name, tagPattern)));
        }

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var pattern = $"%{filter.Search.Trim()}%";
            query = query.Where(t =>
                EF.Functions.Like(t.Title, pattern) ||
                (t.Description != null && EF.Functions.Like(t.Description, pattern)) ||
                t.Tags.Any(tag => EF.Functions.Like(tag.Name, pattern)));
        }

        if (filter.DeadlineFrom.HasValue)
        {
            query = query.Where(t => t.Deadline != null && t.Deadline >= filter.DeadlineFrom.Value);
        }

        if (filter.DeadlineTo.HasValue)
        {
            query = query.Where(t => t.Deadline != null && t.Deadline <= filter.DeadlineTo.Value);
        }

        if (filter.OverdueOnly == true)
        {
            var nowUtc = DateTime.UtcNow;
            query = query.Where(t =>
                t.Deadline != null &&
                t.Deadline < nowUtc &&
                t.Status != TaskItemStatus.Done);
        }

        if (filter.HasAttachments.HasValue)
        {
            query = filter.HasAttachments.Value
                ? query.Where(t => t.Attachments.Any())
                : query.Where(t => !t.Attachments.Any());
        }

        if (filter.CreatedFrom.HasValue)
        {
            query = query.Where(t => t.CreatedAtUtc >= filter.CreatedFrom.Value);
        }

        if (filter.CreatedTo.HasValue)
        {
            query = query.Where(t => t.CreatedAtUtc <= filter.CreatedTo.Value);
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var isDesc = string.Equals(filter.SortDir, "desc", StringComparison.OrdinalIgnoreCase);
        query = (filter.SortBy?.Trim().ToLowerInvariant()) switch
        {
            "title" => isDesc
                ? query.OrderByDescending(t => t.Title)
                : query.OrderBy(t => t.Title),
            "createdat" => isDesc
                ? query.OrderByDescending(t => t.CreatedAtUtc)
                : query.OrderBy(t => t.CreatedAtUtc),
            "updatedat" => isDesc
                ? query.OrderByDescending(t => t.UpdatedAtUtc)
                : query.OrderBy(t => t.UpdatedAtUtc),
            "deadline" => isDesc
                ? query.OrderBy(t => t.Deadline == null).ThenByDescending(t => t.Deadline)
                : query.OrderBy(t => t.Deadline == null).ThenBy(t => t.Deadline),
            "status" => isDesc
                ? query.OrderByDescending(t => t.Status).ThenBy(t => t.SortOrder)
                : query.OrderBy(t => t.Status).ThenBy(t => t.SortOrder),
            _ => isDesc
                ? query.OrderByDescending(t => t.SortOrder).ThenByDescending(t => t.CreatedAtUtc)
                : query.OrderBy(t => t.SortOrder).ThenByDescending(t => t.CreatedAtUtc),
        };

        var items = await query
            .AsSplitQuery()
            .Include(t => t.Tags)
            .Include(t => t.Attachments)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return new PagedList<TaskItem>(items, totalCount, page, pageSize);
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
