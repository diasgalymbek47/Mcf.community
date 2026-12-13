namespace Application.Docs;

public sealed record DocPageDto(
    Guid Id,
    string Title,
    string Content,
    string? Icon,
    Guid? ParentId,
    int SortOrder,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record CreateDocPageInput(
    string Title,
    string? Content,
    string? Icon,
    Guid? ParentId);

public sealed record UpdateDocPageInput(
    string Title,
    string? Content,
    string? Icon,
    Guid? ParentId);
