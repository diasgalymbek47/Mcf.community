using Application.Abstractions;
using Ardalis.Result;
using Domain.Common;
using Domain.Entities;
using Domain.Repositories;

namespace Application.Docs;

public sealed class DocPageService(
    IDocPageRepository repository,
    IUnitOfWork unitOfWork) : IDocPageService
{
    public async Task<PagedList<DocPageDto>> GetPagedAsync(
        DocPageSearchQuery query,
        CancellationToken cancellationToken = default)
    {
        var (page, pageSize) = PaginationDefaults.Normalize(query.Page, query.PageSize, defaultPageSize: 50);

        var filter = new DocPageQueryFilter
        {
            Page = page,
            PageSize = pageSize,
            Search = query.Search,
            ParentId = query.ParentId,
            RootOnly = query.RootOnly,
            Icon = query.Icon,
            CreatedFrom = query.CreatedFrom,
            CreatedTo = query.CreatedTo,
            UpdatedFrom = query.UpdatedFrom,
            UpdatedTo = query.UpdatedTo,
            SortBy = query.SortBy,
            SortDir = query.SortDir,
        };

        var result = await repository.GetPagedAsync(filter, cancellationToken);
        return new PagedList<DocPageDto>(
            result.Items.Select(MapToDto).ToList(),
            result.TotalCount,
            result.Page,
            result.PageSize);
    }

    public async Task<Result<DocPageDto>> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var page = await repository.GetByIdAsync(id, cancellationToken);
        if (page is null)
            return Result<DocPageDto>.NotFound($"Document page with id '{id}' was not found.");

        return Result<DocPageDto>.Success(MapToDto(page));
    }

    public async Task<Result<DocPageDto>> CreateAsync(
        CreateDocPageInput input,
        CancellationToken cancellationToken = default)
    {
        var errors = ValidateFields(input.Title, input.Content);
        if (errors.Count > 0)
            return Result<DocPageDto>.Invalid(errors);

        if (input.ParentId.HasValue && !await repository.ExistsAsync(input.ParentId.Value, cancellationToken))
            return Result<DocPageDto>.Invalid(
                new ValidationError("ParentId", $"Parent page '{input.ParentId.Value}' was not found."));

        var nextOrder = await repository.GetNextSortOrderAsync(input.ParentId, cancellationToken);
        var page = DocPage.Create(input.Title, input.Content, input.Icon, input.ParentId, nextOrder);

        await repository.AddAsync(page, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result<DocPageDto>.Success(MapToDto(page));
    }

    public async Task<Result<DocPageDto>> UpdateAsync(
        Guid id,
        UpdateDocPageInput input,
        CancellationToken cancellationToken = default)
    {
        var errors = ValidateFields(input.Title, input.Content);
        if (errors.Count > 0)
            return Result<DocPageDto>.Invalid(errors);

        var page = await repository.GetByIdAsync(id, cancellationToken);
        if (page is null)
            return Result<DocPageDto>.NotFound($"Document page with id '{id}' was not found.");

        if (input.ParentId.HasValue)
        {
            if (input.ParentId.Value == id)
                return Result<DocPageDto>.Invalid(
                    new ValidationError("ParentId", "A page cannot be its own parent."));

            var parentMap = await repository.GetParentMapAsync(cancellationToken);
            if (!parentMap.ContainsKey(input.ParentId.Value))
                return Result<DocPageDto>.Invalid(
                    new ValidationError("ParentId", $"Parent page '{input.ParentId.Value}' was not found."));

            if (WouldCreateCycle(id, input.ParentId.Value, parentMap))
                return Result<DocPageDto>.Invalid(
                    new ValidationError("ParentId", "Cannot move a page inside one of its own child pages."));
        }

        var parentChanged = page.ParentId != input.ParentId;
        page.Update(input.Title, input.Content, input.Icon, input.ParentId);

        if (parentChanged)
        {
            var nextOrder = await repository.GetNextSortOrderAsync(input.ParentId, cancellationToken);
            page.SetSortOrder(nextOrder);
        }

        repository.Update(page);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result<DocPageDto>.Success(MapToDto(page));
    }

    public async Task<Result> DeleteAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var page = await repository.GetByIdAsync(id, cancellationToken);
        if (page is null)
            return Result.NotFound($"Document page with id '{id}' was not found.");

        repository.Remove(page);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }

    private static bool WouldCreateCycle(
        Guid pageId,
        Guid candidateParentId,
        IReadOnlyDictionary<Guid, Guid?> parentMap)
    {
        Guid? current = candidateParentId;
        var visited = new HashSet<Guid>();
        while (current.HasValue && visited.Add(current.Value))
        {
            if (current.Value == pageId)
                return true;

            parentMap.TryGetValue(current.Value, out current);
        }

        return false;
    }

    private static List<ValidationError> ValidateFields(string title, string? content)
    {
        var errors = new List<ValidationError>();
        var trimmed = title?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(trimmed))
        {
            errors.Add(new ValidationError(nameof(DocPage.Title), "Page title cannot be empty."));
        }
        else if (trimmed.Length > DocPage.MaxTitleLength)
        {
            errors.Add(new ValidationError(
                nameof(DocPage.Title),
                $"Page title cannot exceed {DocPage.MaxTitleLength} characters."));
        }

        if (!string.IsNullOrEmpty(content) && content.Length > DocPage.MaxContentLength)
        {
            errors.Add(new ValidationError(
                nameof(DocPage.Content),
                $"Page content cannot exceed {DocPage.MaxContentLength} characters."));
        }

        return errors;
    }

    private static DocPageDto MapToDto(DocPage page) =>
        new(
            page.Id,
            page.Title,
            page.Content,
            page.Icon,
            page.ParentId,
            page.SortOrder,
            page.CreatedAtUtc,
            page.UpdatedAtUtc);
}
