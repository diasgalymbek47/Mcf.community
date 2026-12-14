using Domain.Common;
using Domain.Entities;
using Domain.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence.Repositories;

public sealed class TaskTagRepository(AppDbContext dbContext) : ITaskTagRepository
{
    public async Task<PagedList<TaskTag>> GetPagedAsync(
        TaskTagQueryFilter filter,
        CancellationToken cancellationToken = default)
    {
        var (page, pageSize) = PaginationDefaults.Normalize(filter.Page, filter.PageSize);

        IQueryable<TaskTag> query = dbContext.TaskTags.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var pattern = $"%{filter.Search.Trim()}%";
            query = query.Where(t => EF.Functions.Like(t.Name, pattern));
        }

        if (!string.IsNullOrWhiteSpace(filter.NameStartsWith))
        {
            var prefix = $"{filter.NameStartsWith.Trim()}%";
            query = query.Where(t => EF.Functions.Like(t.Name, prefix));
        }

        if (filter.OnlyUsed.HasValue)
        {
            query = filter.OnlyUsed.Value
                ? query.Where(tag => dbContext.Tasks.Any(task => task.Tags.Any(t => t.Id == tag.Id)))
                : query.Where(tag => !dbContext.Tasks.Any(task => task.Tags.Any(t => t.Id == tag.Id)));
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var isDesc = string.Equals(filter.SortDir, "desc", StringComparison.OrdinalIgnoreCase);
        query = (filter.SortBy?.Trim().ToLowerInvariant()) switch
        {
            "id" => isDesc ? query.OrderByDescending(t => t.Id) : query.OrderBy(t => t.Id),
            _ => isDesc ? query.OrderByDescending(t => t.Name) : query.OrderBy(t => t.Name),
        };

        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return new PagedList<TaskTag>(items, totalCount, page, pageSize);
    }

    public async Task<TaskTag?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return await dbContext.TaskTags
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken);
    }

    public async Task<IReadOnlyList<TaskTag>> GetByIdsAsync(
        IEnumerable<Guid> ids,
        CancellationToken cancellationToken = default)
    {
        var idList = ids.Distinct().ToList();
        if (idList.Count == 0)
            return [];

        return await dbContext.TaskTags
            .Where(t => idList.Contains(t.Id))
            .ToListAsync(cancellationToken);
    }

    public async Task<bool> ExistsByNameAsync(
        string name,
        Guid? excludeId = null,
        CancellationToken cancellationToken = default)
    {
        var normalized = name.Trim();
        var query = dbContext.TaskTags
            .AsNoTracking()
            .Where(t => EF.Functions.Collate(t.Name, "NOCASE") == normalized);

        if (excludeId.HasValue)
            query = query.Where(t => t.Id != excludeId.Value);

        return await query.AnyAsync(cancellationToken);
    }

    public async Task AddAsync(TaskTag tag, CancellationToken cancellationToken = default)
    {
        await dbContext.TaskTags.AddAsync(tag, cancellationToken);
    }

    public void Update(TaskTag tag)
    {
        dbContext.TaskTags.Update(tag);
    }

    public void Remove(TaskTag tag)
    {
        dbContext.TaskTags.Remove(tag);
    }
}
