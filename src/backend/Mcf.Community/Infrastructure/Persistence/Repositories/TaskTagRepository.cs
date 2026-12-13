using Domain.Entities;
using Domain.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence.Repositories;

public sealed class TaskTagRepository(AppDbContext dbContext) : ITaskTagRepository
{
    public async Task<IReadOnlyList<TaskTag>> GetAllAsync(CancellationToken cancellationToken = default)
    {
        return await dbContext.TaskTags
            .AsNoTracking()
            .OrderBy(t => t.Name)
            .ToListAsync(cancellationToken);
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
