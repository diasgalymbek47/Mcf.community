using Api.Endpoints.TaskTags;
using Application.Tasks;

namespace Api.Endpoints.Tasks;

public sealed record TaskAttachmentResponse(
    Guid Id,
    string FileName,
    string ContentType,
    long SizeBytes,
    DateTime UploadedAtUtc,
    string Url)
{
    public static TaskAttachmentResponse FromDto(Guid taskId, TaskAttachmentDto dto) =>
        new(
            dto.Id,
            dto.FileName,
            dto.ContentType,
            dto.SizeBytes,
            dto.UploadedAtUtc,
            $"/api/tasks/{taskId}/attachments/{dto.Id}");
}

public sealed record TaskItemResponse(
    Guid Id,
    string Title,
    string? Description,
    string Status,
    int SortOrder,
    DateTime? Deadline,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc,
    IReadOnlyList<TaskTagResponse> Tags,
    IReadOnlyList<TaskAttachmentResponse> Attachments)
{
    public static TaskItemResponse FromDto(TaskItemDto dto) =>
        new(
            dto.Id,
            dto.Title,
            dto.Description,
            dto.Status,
            dto.SortOrder,
            dto.Deadline,
            dto.CreatedAtUtc,
            dto.UpdatedAtUtc,
            dto.Tags.Select(TaskTagResponse.FromDto).ToList(),
            dto.Attachments.Select(a => TaskAttachmentResponse.FromDto(dto.Id, a)).ToList());
}
