using Application.Abstractions;
using Application.Settings;
using Application.TaskTags;
using Ardalis.Result;
using Domain.Common;
using Domain.Entities;
using Domain.Enums;
using Domain.Repositories;

namespace Application.Tasks;

public sealed class TaskItemService(
    ITaskItemRepository taskRepository,
    ITaskTagRepository tagRepository,
    IFileStorage fileStorage,
    IUnitOfWork unitOfWork,
    IRuntimeSettingsProvider settingsProvider) : ITaskItemService
{
    public long MaxAttachmentSizeBytes =>
        Math.Max(1, settingsProvider.Current.Storage.MaxAttachmentSizeMb) * 1024L * 1024L;

    public async Task<PagedList<TaskItemDto>> GetPagedAsync(
        TaskSearchQuery query,
        CancellationToken cancellationToken = default)
    {
        TaskItemStatus? parsedStatus = null;
        if (!string.IsNullOrWhiteSpace(query.Status) &&
            Enum.TryParse<TaskItemStatus>(query.Status.Trim(), ignoreCase: true, out var s) &&
            Enum.IsDefined(s))
        {
            parsedStatus = s;
        }

        var (page, pageSize) = PaginationDefaults.Normalize(query.Page, query.PageSize);

        var filter = new TaskItemQueryFilter
        {
            Page = page,
            PageSize = pageSize,
            Search = query.Search,
            Status = parsedStatus,
            TagId = query.TagId,
            TagName = query.TagName,
            DeadlineFrom = query.DeadlineFrom,
            DeadlineTo = query.DeadlineTo,
            OverdueOnly = query.OverdueOnly,
            HasAttachments = query.HasAttachments,
            CreatedFrom = query.CreatedFrom,
            CreatedTo = query.CreatedTo,
            SortBy = query.SortBy,
            SortDir = query.SortDir,
        };

        var result = await taskRepository.GetPagedAsync(filter, cancellationToken);
        return new PagedList<TaskItemDto>(
            result.Items.Select(MapToDto).ToList(),
            result.TotalCount,
            result.Page,
            result.PageSize);
    }

    public async Task<Result<TaskItemDto>> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var task = await taskRepository.GetByIdAsync(id, cancellationToken);
        if (task is null)
            return Result<TaskItemDto>.NotFound($"Task with id '{id}' was not found.");

        return Result<TaskItemDto>.Success(MapToDto(task));
    }

    public async Task<Result<TaskItemDto>> CreateAsync(CreateTaskInput input, CancellationToken cancellationToken = default)
    {
        var validationErrors = ValidateTaskFields(input.Title, input.Description);

        var statusResult = ParseStatusOrDefault(input.Status, TaskItemStatus.Todo);
        if (!statusResult.IsSuccess)
            validationErrors.AddRange(statusResult.ValidationErrors);

        if (validationErrors.Count > 0)
            return Result<TaskItemDto>.Invalid(validationErrors);

        var tagsResult = await ResolveTagsAsync(input.TagIds, cancellationToken);
        if (!tagsResult.IsSuccess)
            return Result<TaskItemDto>.Invalid(tagsResult.ValidationErrors);

        var targetStatus = statusResult.Value;
        var nextSortOrder = await taskRepository.GetNextSortOrderAsync(targetStatus, cancellationToken);

        var task = TaskItem.Create(
            input.Title,
            input.Description,
            input.Deadline,
            tagsResult.Value,
            targetStatus,
            nextSortOrder);

        await taskRepository.AddAsync(task, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result<TaskItemDto>.Success(MapToDto(task));
    }

    public async Task<Result<TaskItemDto>> UpdateAsync(
        Guid id,
        UpdateTaskInput input,
        CancellationToken cancellationToken = default)
    {
        var validationErrors = ValidateTaskFields(input.Title, input.Description);

        var task = await taskRepository.GetByIdAsync(id, cancellationToken);
        if (task is null)
            return Result<TaskItemDto>.NotFound($"Task with id '{id}' was not found.");

        var statusResult = ParseStatusOrDefault(input.Status, task.Status);
        if (!statusResult.IsSuccess)
            validationErrors.AddRange(statusResult.ValidationErrors);

        if (validationErrors.Count > 0)
            return Result<TaskItemDto>.Invalid(validationErrors);

        var tagsResult = await ResolveTagsAsync(input.TagIds, cancellationToken);
        if (!tagsResult.IsSuccess)
            return Result<TaskItemDto>.Invalid(tagsResult.ValidationErrors);

        var newStatus = statusResult.Value;
        var statusChanged = newStatus != task.Status;

        task.Update(input.Title, input.Description, input.Deadline, tagsResult.Value, newStatus);

        if (statusChanged)
        {
            var nextSortOrder = await taskRepository.GetNextSortOrderAsync(newStatus, cancellationToken);
            task.SetSortOrder(nextSortOrder);
        }

        taskRepository.Update(task);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result<TaskItemDto>.Success(MapToDto(task));
    }

    public async Task<Result<TaskItemDto>> MoveAsync(
        Guid id,
        MoveTaskInput input,
        CancellationToken cancellationToken = default)
    {
        var statusResult = ParseStatusRequired(input.Status);
        if (!statusResult.IsSuccess)
            return Result<TaskItemDto>.Invalid(statusResult.ValidationErrors);

        if (input.SortOrder < 0)
            return Result<TaskItemDto>.Invalid(new ValidationError("SortOrder", "SortOrder cannot be negative."));

        var task = await taskRepository.GetByIdAsync(id, cancellationToken);
        if (task is null)
            return Result<TaskItemDto>.NotFound($"Task with id '{id}' was not found.");

        var previousStatus = task.Status;
        var targetStatus = statusResult.Value;

        var targetSiblings = (await taskRepository.GetByStatusTrackedAsync(targetStatus, cancellationToken))
            .Where(t => t.Id != id)
            .ToList();

        var clampedIndex = Math.Clamp(input.SortOrder, 0, targetSiblings.Count);
        targetSiblings.Insert(clampedIndex, task);

        for (var i = 0; i < targetSiblings.Count; i++)
        {
            if (targetSiblings[i].Id == id)
            {
                task.MoveTo(targetStatus, i);
            }
            else
            {
                targetSiblings[i].SetSortOrder(i);
            }
        }

        if (previousStatus != targetStatus)
        {
            var oldSiblings = (await taskRepository.GetByStatusTrackedAsync(previousStatus, cancellationToken))
                .Where(t => t.Id != id)
                .ToList();

            for (var i = 0; i < oldSiblings.Count; i++)
            {
                oldSiblings[i].SetSortOrder(i);
            }
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Result<TaskItemDto>.Success(MapToDto(task));
    }

    public async Task<Result> DeleteAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var task = await taskRepository.GetByIdAsync(id, cancellationToken);
        if (task is null)
            return Result.NotFound($"Task with id '{id}' was not found.");

        var storedFiles = task.Attachments.Select(a => a.StoredFileName).ToList();

        taskRepository.Remove(task);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        foreach (var storedFile in storedFiles)
        {
            await fileStorage.DeleteAsync(storedFile, cancellationToken);
        }

        return Result.Success();
    }

    public async Task<Result<TaskAttachmentDto>> AddAttachmentAsync(
        Guid taskId,
        UploadAttachmentInput input,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(input.FileName))
            return Result<TaskAttachmentDto>.Invalid(new ValidationError("File", "File name is required."));

        if (input.SizeBytes <= 0)
            return Result<TaskAttachmentDto>.Invalid(new ValidationError("File", "File cannot be empty."));

        if (input.SizeBytes > MaxAttachmentSizeBytes)
            return Result<TaskAttachmentDto>.Invalid(new ValidationError(
                "File",
                $"File size cannot exceed {MaxAttachmentSizeBytes / (1024 * 1024)} MB."));

        var task = await taskRepository.GetByIdAsync(taskId, cancellationToken);
        if (task is null)
            return Result<TaskAttachmentDto>.NotFound($"Task with id '{taskId}' was not found.");

        var storedFileName = await fileStorage.SaveAsync(input.Content, input.FileName, cancellationToken);
        try
        {
            var attachment = task.AddAttachment(
                input.FileName,
                storedFileName,
                input.ContentType,
                input.SizeBytes);

            await unitOfWork.SaveChangesAsync(cancellationToken);
            return Result<TaskAttachmentDto>.Success(MapAttachmentToDto(attachment));
        }
        catch
        {
            await fileStorage.DeleteAsync(storedFileName, cancellationToken);
            throw;
        }
    }

    public async Task<Result<AttachmentContentDto>> GetAttachmentContentAsync(
        Guid taskId,
        Guid attachmentId,
        CancellationToken cancellationToken = default)
    {
        var task = await taskRepository.GetByIdAsync(taskId, cancellationToken);
        if (task is null)
            return Result<AttachmentContentDto>.NotFound($"Task with id '{taskId}' was not found.");

        var attachment = task.Attachments.FirstOrDefault(a => a.Id == attachmentId);
        if (attachment is null)
            return Result<AttachmentContentDto>.NotFound($"Attachment with id '{attachmentId}' was not found.");

        var stream = await fileStorage.OpenReadAsync(attachment.StoredFileName, cancellationToken);
        if (stream is null)
            return Result<AttachmentContentDto>.NotFound("Attachment file was not found in storage.");

        return Result<AttachmentContentDto>.Success(
            new AttachmentContentDto(stream, attachment.FileName, attachment.ContentType));
    }

    public async Task<Result> DeleteAttachmentAsync(
        Guid taskId,
        Guid attachmentId,
        CancellationToken cancellationToken = default)
    {
        var task = await taskRepository.GetByIdAsync(taskId, cancellationToken);
        if (task is null)
            return Result.NotFound($"Task with id '{taskId}' was not found.");

        var removed = task.RemoveAttachment(attachmentId);
        if (removed is null)
            return Result.NotFound($"Attachment with id '{attachmentId}' was not found.");

        await unitOfWork.SaveChangesAsync(cancellationToken);
        await fileStorage.DeleteAsync(removed.StoredFileName, cancellationToken);

        return Result.Success();
    }

    private async Task<Result<IReadOnlyList<TaskTag>>> ResolveTagsAsync(
        IReadOnlyCollection<Guid>? tagIds,
        CancellationToken cancellationToken)
    {
        if (tagIds is null || tagIds.Count == 0)
            return Result<IReadOnlyList<TaskTag>>.Success([]);

        var uniqueIds = tagIds.Distinct().ToList();
        var foundTags = await tagRepository.GetByIdsAsync(uniqueIds, cancellationToken);

        if (foundTags.Count != uniqueIds.Count)
        {
            var foundSet = foundTags.Select(t => t.Id).ToHashSet();
            var missing = uniqueIds.Where(id => !foundSet.Contains(id));
            return Result<IReadOnlyList<TaskTag>>.Invalid(
                new ValidationError("TagIds", $"Unknown tag IDs: {string.Join(", ", missing)}"));
        }

        return Result<IReadOnlyList<TaskTag>>.Success(foundTags);
    }

    private static Result<TaskItemStatus> ParseStatusOrDefault(string? rawStatus, TaskItemStatus defaultStatus)
    {
        if (string.IsNullOrWhiteSpace(rawStatus))
            return Result<TaskItemStatus>.Success(defaultStatus);

        return ParseStatusRequired(rawStatus);
    }

    private static Result<TaskItemStatus> ParseStatusRequired(string? rawStatus)
    {
        if (!string.IsNullOrWhiteSpace(rawStatus) &&
            Enum.TryParse<TaskItemStatus>(rawStatus.Trim(), ignoreCase: true, out var parsed) &&
            Enum.IsDefined(parsed))
        {
            return Result<TaskItemStatus>.Success(parsed);
        }

        var allowed = string.Join(", ", Enum.GetNames<TaskItemStatus>());
        return Result<TaskItemStatus>.Invalid(
            new ValidationError("Status", $"Invalid status '{rawStatus}'. Allowed values: {allowed}."));
    }

    private static List<ValidationError> ValidateTaskFields(string title, string? description)
    {
        var errors = new List<ValidationError>();
        var trimmedTitle = title?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(trimmedTitle))
        {
            errors.Add(new ValidationError(nameof(TaskItem.Title), "Task title cannot be empty."));
        }
        else if (trimmedTitle.Length > TaskItem.MaxTitleLength)
        {
            errors.Add(new ValidationError(
                nameof(TaskItem.Title),
                $"Task title cannot exceed {TaskItem.MaxTitleLength} characters."));
        }

        if (!string.IsNullOrWhiteSpace(description) && description.Trim().Length > TaskItem.MaxDescriptionLength)
        {
            errors.Add(new ValidationError(
                nameof(TaskItem.Description),
                $"Task description cannot exceed {TaskItem.MaxDescriptionLength} characters."));
        }

        return errors;
    }

    private static TaskItemDto MapToDto(TaskItem task) =>
        new(
            task.Id,
            task.Title,
            task.Description,
            task.Status.ToString(),
            task.SortOrder,
            task.Deadline,
            task.CreatedAtUtc,
            task.UpdatedAtUtc,
            task.Tags.OrderBy(t => t.Name).Select(t => new TaskTagDto(t.Id, t.Name)).ToList(),
            task.Attachments.OrderByDescending(a => a.UploadedAtUtc).Select(MapAttachmentToDto).ToList());

    private static TaskAttachmentDto MapAttachmentToDto(TaskAttachment attachment) =>
        new(
            attachment.Id,
            attachment.FileName,
            attachment.ContentType,
            attachment.SizeBytes,
            attachment.UploadedAtUtc);
}
