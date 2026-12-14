using Ardalis.Result;
using Domain.Common;

namespace Application.Tasks;

public sealed record TaskSearchQuery(
    int? Page = null,
    int? PageSize = null,
    string? Search = null,
    string? Status = null,
    Guid? TagId = null,
    string? TagName = null,
    DateTime? DeadlineFrom = null,
    DateTime? DeadlineTo = null,
    bool? OverdueOnly = null,
    bool? HasAttachments = null,
    DateTime? CreatedFrom = null,
    DateTime? CreatedTo = null,
    string? SortBy = null,
    string? SortDir = null);

public interface ITaskItemService
{
    Task<PagedList<TaskItemDto>> GetPagedAsync(
        TaskSearchQuery query,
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
