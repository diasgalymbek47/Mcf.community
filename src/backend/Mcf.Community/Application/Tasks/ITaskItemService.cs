using Ardalis.Result;

namespace Application.Tasks;

public interface ITaskItemService
{
    Task<IReadOnlyList<TaskItemDto>> GetAllAsync(
        Guid? tagId = null,
        string? search = null,
        string? status = null,
        CancellationToken cancellationToken = default);
    Task<Result<TaskItemDto>> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Result<TaskItemDto>> CreateAsync(CreateTaskInput input, CancellationToken cancellationToken = default);
    Task<Result<TaskItemDto>> UpdateAsync(Guid id, UpdateTaskInput input, CancellationToken cancellationToken = default);
    Task<Result<TaskItemDto>> MoveAsync(Guid id, MoveTaskInput input, CancellationToken cancellationToken = default);
    Task<Result> DeleteAsync(Guid id, CancellationToken cancellationToken = default);

    Task<Result<TaskAttachmentDto>> AddAttachmentAsync(
        Guid taskId,
        UploadAttachmentInput input,
        CancellationToken cancellationToken = default);
    Task<Result<AttachmentContentDto>> GetAttachmentContentAsync(
        Guid taskId,
        Guid attachmentId,
        CancellationToken cancellationToken = default);
    Task<Result> DeleteAttachmentAsync(
        Guid taskId,
        Guid attachmentId,
        CancellationToken cancellationToken = default);
}
