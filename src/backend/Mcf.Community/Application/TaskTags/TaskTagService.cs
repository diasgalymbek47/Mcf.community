using Application.Abstractions;
using Ardalis.Result;
using Domain.Entities;
using Domain.Repositories;

namespace Application.TaskTags;

public sealed class TaskTagService(
    ITaskTagRepository repository,
    IUnitOfWork unitOfWork) : ITaskTagService
{
    public async Task<IReadOnlyList<TaskTagDto>> GetAllAsync(CancellationToken cancellationToken = default)
    {
        var tags = await repository.GetAllAsync(cancellationToken);
        return tags.Select(t => new TaskTagDto(t.Id, t.Name)).ToList();
    }

    public async Task<Result<TaskTagDto>> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tag = await repository.GetByIdAsync(id, cancellationToken);
        if (tag is null)
            return Result<TaskTagDto>.NotFound($"TaskTag with id '{id}' was not found.");

        return Result<TaskTagDto>.Success(new TaskTagDto(tag.Id, tag.Name));
    }

    public async Task<Result<TaskTagDto>> CreateAsync(string name, CancellationToken cancellationToken = default)
    {
        var normalizedName = name?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(normalizedName))
            return Result<TaskTagDto>.Invalid(new ValidationError(nameof(TaskTag.Name), "Tag name cannot be empty."));

        if (normalizedName.Length > TaskTag.MaxNameLength)
            return Result<TaskTagDto>.Invalid(new ValidationError(
                nameof(TaskTag.Name),
                $"Tag name cannot exceed {TaskTag.MaxNameLength} characters."));

        if (await repository.ExistsByNameAsync(normalizedName, cancellationToken: cancellationToken))
            return Result<TaskTagDto>.Conflict($"TaskTag '{normalizedName}' already exists.");

        var tag = TaskTag.Create(normalizedName);
        await repository.AddAsync(tag, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result<TaskTagDto>.Success(new TaskTagDto(tag.Id, tag.Name));
    }

    public async Task<Result<TaskTagDto>> UpdateAsync(Guid id, string name, CancellationToken cancellationToken = default)
    {
        var normalizedName = name?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(normalizedName))
            return Result<TaskTagDto>.Invalid(new ValidationError(nameof(TaskTag.Name), "Tag name cannot be empty."));

        if (normalizedName.Length > TaskTag.MaxNameLength)
            return Result<TaskTagDto>.Invalid(new ValidationError(
                nameof(TaskTag.Name),
                $"Tag name cannot exceed {TaskTag.MaxNameLength} characters."));

        var tag = await repository.GetByIdAsync(id, cancellationToken);
        if (tag is null)
            return Result<TaskTagDto>.NotFound($"TaskTag with id '{id}' was not found.");

        if (await repository.ExistsByNameAsync(normalizedName, excludeId: id, cancellationToken: cancellationToken))
            return Result<TaskTagDto>.Conflict($"TaskTag '{normalizedName}' already exists.");

        tag.Rename(normalizedName);
        repository.Update(tag);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result<TaskTagDto>.Success(new TaskTagDto(tag.Id, tag.Name));
    }

    public async Task<Result> DeleteAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tag = await repository.GetByIdAsync(id, cancellationToken);
        if (tag is null)
            return Result.NotFound($"TaskTag with id '{id}' was not found.");

        repository.Remove(tag);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
