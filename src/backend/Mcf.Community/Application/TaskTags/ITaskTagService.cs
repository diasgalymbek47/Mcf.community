using Ardalis.Result;

namespace Application.TaskTags;

public interface ITaskTagService
{
    Task<IReadOnlyList<TaskTagDto>> GetAllAsync(CancellationToken cancellationToken = default);
    Task<Result<TaskTagDto>> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Result<TaskTagDto>> CreateAsync(string name, CancellationToken cancellationToken = default);
    Task<Result<TaskTagDto>> UpdateAsync(Guid id, string name, CancellationToken cancellationToken = default);
    Task<Result> DeleteAsync(Guid id, CancellationToken cancellationToken = default);
}
