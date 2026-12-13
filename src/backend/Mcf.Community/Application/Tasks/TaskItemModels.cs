using Application.TaskTags;

namespace Application.Tasks;

public sealed record TaskAttachmentDto(
    Guid Id,
    string FileName,
    string ContentType,
    long SizeBytes,
    DateTime UploadedAtUtc);

public sealed record TaskItemDto(
    Guid Id,
    string Title,
    string? Description,
    string Status,
    int SortOrder,
    DateTime? Deadline,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc,
    IReadOnlyList<TaskTagDto> Tags,
    IReadOnlyList<TaskAttachmentDto> Attachments);

public sealed record CreateTaskInput(
    string Title,
    string? Description,
    DateTime? Deadline,
    IReadOnlyCollection<Guid>? TagIds,
    string? Status = null);

public sealed record UpdateTaskInput(
    string Title,
    string? Description,
    DateTime? Deadline,
    IReadOnlyCollection<Guid>? TagIds,
    string? Status = null);

public sealed record MoveTaskInput(
    string Status,
    int SortOrder);

public sealed record UploadAttachmentInput(
    Stream Content,
    string FileName,
    string ContentType,
    long SizeBytes);

public sealed record AttachmentContentDto(
    Stream Content,
    string FileName,
    string ContentType);
