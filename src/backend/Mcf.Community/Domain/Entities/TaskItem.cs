using Domain.Enums;

namespace Domain.Entities;

public class TaskItem
{
    public const int MaxTitleLength = 200;
    public const int MaxDescriptionLength = 4000;

    private readonly List<TaskTag> _tags = [];
    private readonly List<TaskAttachment> _attachments = [];

    public Guid Id { get; private set; }
    public string Title { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public TaskItemStatus Status { get; private set; } = TaskItemStatus.Todo;
    public int SortOrder { get; private set; }
    public DateTime? Deadline { get; private set; }
    public DateTime CreatedAtUtc { get; private set; }
    public DateTime UpdatedAtUtc { get; private set; }

    public IReadOnlyCollection<TaskTag> Tags => _tags.AsReadOnly();
    public IReadOnlyCollection<TaskAttachment> Attachments => _attachments.AsReadOnly();

    private TaskItem()
    {
    }

    private TaskItem(
        Guid id,
        string title,
        string? description,
        TaskItemStatus status,
        int sortOrder,
        DateTime? deadline,
        DateTime createdAtUtc)
    {
        Id = id;
        Title = title;
        Description = description;
        Status = status;
        SortOrder = sortOrder;
        Deadline = deadline;
        CreatedAtUtc = createdAtUtc;
        UpdatedAtUtc = createdAtUtc;
    }

    public static TaskItem Create(
        string title,
        string? description,
        DateTime? deadline,
        IEnumerable<TaskTag>? tags = null,
        TaskItemStatus status = TaskItemStatus.Todo,
        int sortOrder = 0)
    {
        var normalizedTitle = ValidateTitle(title);
        var normalizedDescription = NormalizeDescription(description);
        var normalizedDeadline = NormalizeDeadline(deadline);
        ValidateStatus(status);

        var task = new TaskItem(
            Guid.CreateVersion7(),
            normalizedTitle,
            normalizedDescription,
            status,
            Math.Max(0, sortOrder),
            normalizedDeadline,
            DateTime.UtcNow);

        if (tags is not null)
        {
            task.SetTags(tags);
        }

        return task;
    }

    public void Update(
        string title,
        string? description,
        DateTime? deadline,
        IEnumerable<TaskTag> tags,
        TaskItemStatus status)
    {
        ValidateStatus(status);
        Title = ValidateTitle(title);
        Description = NormalizeDescription(description);
        Deadline = NormalizeDeadline(deadline);
        Status = status;
        SetTags(tags);
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void MoveTo(TaskItemStatus status, int sortOrder)
    {
        ValidateStatus(status);
        Status = status;
        SortOrder = Math.Max(0, sortOrder);
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void SetSortOrder(int sortOrder)
    {
        SortOrder = Math.Max(0, sortOrder);
    }

    public void SetTags(IEnumerable<TaskTag> tags)
    {
        _tags.Clear();
        var seen = new HashSet<Guid>();
        foreach (var tag in tags)
        {
            if (seen.Add(tag.Id))
            {
                _tags.Add(tag);
            }
        }
    }

    public TaskAttachment AddAttachment(
        string fileName,
        string storedFileName,
        string contentType,
        long sizeBytes)
    {
        var attachment = TaskAttachment.Create(Id, fileName, storedFileName, contentType, sizeBytes);
        _attachments.Add(attachment);
        UpdatedAtUtc = DateTime.UtcNow;
        return attachment;
    }

    public TaskAttachment? RemoveAttachment(Guid attachmentId)
    {
        var attachment = _attachments.FirstOrDefault(a => a.Id == attachmentId);
        if (attachment is null)
            return null;

        _attachments.Remove(attachment);
        UpdatedAtUtc = DateTime.UtcNow;
        return attachment;
    }

    private static string ValidateTitle(string title)
    {
        if (string.IsNullOrWhiteSpace(title))
            throw new ArgumentException("Task title cannot be empty.", nameof(title));

        var trimmed = title.Trim();
        if (trimmed.Length > MaxTitleLength)
            throw new ArgumentException($"Task title cannot exceed {MaxTitleLength} characters.", nameof(title));

        return trimmed;
    }

    private static string? NormalizeDescription(string? description)
    {
        if (string.IsNullOrWhiteSpace(description))
            return null;

        var trimmed = description.Trim();
        if (trimmed.Length > MaxDescriptionLength)
            throw new ArgumentException(
                $"Task description cannot exceed {MaxDescriptionLength} characters.",
                nameof(description));

        return trimmed;
    }

    private static DateTime? NormalizeDeadline(DateTime? deadline)
    {
        if (!deadline.HasValue)
            return null;

        return deadline.Value.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(deadline.Value, DateTimeKind.Utc)
            : deadline.Value.ToUniversalTime();
    }

    private static void ValidateStatus(TaskItemStatus status)
    {
        if (!Enum.IsDefined(status))
            throw new ArgumentOutOfRangeException(nameof(status), status, "Invalid task status.");
    }
}
