using Application.Docs;

namespace Api.Endpoints.Docs;

public sealed record DocPageResponse(
    Guid Id,
    string Title,
    string Content,
    string? Icon,
    Guid? ParentId,
    int SortOrder,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc)
{
    public static DocPageResponse FromDto(DocPageDto dto) =>
        new(
            dto.Id,
            dto.Title,
            dto.Content,
            dto.Icon,
            dto.ParentId,
            dto.SortOrder,
            dto.CreatedAtUtc,
            dto.UpdatedAtUtc);
}
