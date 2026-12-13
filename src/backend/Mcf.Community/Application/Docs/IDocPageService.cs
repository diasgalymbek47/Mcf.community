using Ardalis.Result;

namespace Application.Docs;

public interface IDocPageService
{
    Task<IReadOnlyList<DocPageDto>> GetAllAsync(string? search = null, CancellationToken cancellationToken = default);
    Task<Result<DocPageDto>> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Result<DocPageDto>> CreateAsync(CreateDocPageInput input, CancellationToken cancellationToken = default);
    Task<Result<DocPageDto>> UpdateAsync(Guid id, UpdateDocPageInput input, CancellationToken cancellationToken = default);
    Task<Result> DeleteAsync(Guid id, CancellationToken cancellationToken = default);
}
