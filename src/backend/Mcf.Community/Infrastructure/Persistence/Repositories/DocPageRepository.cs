using Domain.Common;
using Domain.Entities;
using Domain.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence.Repositories;

public sealed class DocPageRepository(AppDbContext dbContext) : IDocPageRepository
{
    public async Task<PagedList<DocPage>> GetPagedAsync(
        DocPageQueryFilter filter,
        CancellationToken cancellationToken = default)
    {
        var (page, pageSize) = PaginationDefaults.Normalize(filter.Page, filter.PageSize, defaultPageSize: 50);

        IQueryable<DocPage> query = dbContext.DocPages.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var pattern = $"%{filter.Search.Trim()}%";
            query = query.Where(p =>
                EF.Functions.Like(p.Title, pattern) ||
                EF.Functions.Like(p.Content, pattern));
        }

        if (filter.ParentId.HasValue)
        {
            query = query.Where(p => p.ParentId == filter.ParentId.Value);
        }
        else if (filter.RootOnly == true)
        {
            query = query.Where(p => p.ParentId == null);
        }

        if (!string.IsNullOrWhiteSpace(filter.Icon))
        {
            var icon = filter.Icon.Trim();
            query = query.Where(p => p.Icon == icon);
        }

        if (filter.CreatedFrom.HasValue)
        {
            query = query.Where(p => p.CreatedAtUtc >= filter.CreatedFrom.Value);
        }

        if (filter.CreatedTo.HasValue)
        {
            query = query.Where(p => p.CreatedAtUtc <= filter.CreatedTo.Value);
        }

        if (filter.UpdatedFrom.HasValue)
        {
            query = query.Where(p => p.UpdatedAtUtc >= filter.UpdatedFrom.Value);
        }

        if (filter.UpdatedTo.HasValue)
        {
            query = query.Where(p => p.UpdatedAtUtc <= filter.UpdatedTo.Value);
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var isDesc = string.Equals(filter.SortDir, "desc", StringComparison.OrdinalIgnoreCase);
        query = (filter.SortBy?.Trim().ToLowerInvariant()) switch
        {
            "title" => isDesc
                ? query.OrderByDescending(p => p.Title)
                : query.OrderBy(p => p.Title),
            "createdat" => isDesc
                ? query.OrderByDescending(p => p.CreatedAtUtc)
                : query.OrderBy(p => p.CreatedAtUtc),
            "updatedat" => isDesc
                ? query.OrderByDescending(p => p.UpdatedAtUtc)
                : query.OrderBy(p => p.UpdatedAtUtc),
            _ => isDesc
                ? query.OrderByDescending(p => p.SortOrder).ThenByDescending(p => p.CreatedAtUtc)
                : query.OrderBy(p => p.SortOrder).ThenBy(p => p.CreatedAtUtc),
        };

        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return new PagedList<DocPage>(items, totalCount, page, pageSize);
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
