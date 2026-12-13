using Domain.Entities;
using Domain.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence.Repositories;

public sealed class DocPageRepository(AppDbContext dbContext) : IDocPageRepository
{
    public async Task<IReadOnlyList<DocPage>> GetAllAsync(
        string? search = null,
        CancellationToken cancellationToken = default)
    {
        IQueryable<DocPage> query = dbContext.DocPages.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var pattern = $"%{search.Trim()}%";
            query = query.Where(p =>
                EF.Functions.Like(p.Title, pattern) ||
                EF.Functions.Like(p.Content, pattern));
        }

        return await query
            .OrderBy(p => p.SortOrder)
            .ThenBy(p => p.CreatedAtUtc)
            .ToListAsync(cancellationToken);
    }

    public async Task<DocPage?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return await dbContext.DocPages
            .FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
    }

    public async Task<bool> ExistsAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return await dbContext.DocPages
            .AsNoTracking()
            .AnyAsync(p => p.Id == id, cancellationToken);
    }

    public async Task<int> GetNextSortOrderAsync(
        Guid? parentId,
        CancellationToken cancellationToken = default)
    {
        var maxOrder = await dbContext.DocPages
            .Where(p => p.ParentId == parentId)
            .Select(p => (int?)p.SortOrder)
            .MaxAsync(cancellationToken);

        return maxOrder.HasValue ? maxOrder.Value + 1 : 0;
    }

    public async Task<IReadOnlyDictionary<Guid, Guid?>> GetParentMapAsync(
        CancellationToken cancellationToken = default)
    {
        return await dbContext.DocPages
            .AsNoTracking()
            .ToDictionaryAsync(p => p.Id, p => p.ParentId, cancellationToken);
    }

    public async Task AddAsync(DocPage page, CancellationToken cancellationToken = default)
    {
        await dbContext.DocPages.AddAsync(page, cancellationToken);
    }

    public void Update(DocPage page)
    {
        dbContext.DocPages.Update(page);
    }

    public void Remove(DocPage page)
    {
        dbContext.DocPages.Remove(page);
    }
}
