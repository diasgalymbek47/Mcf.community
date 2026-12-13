namespace Domain.Entities;

public class DocPage
{
    public const int MaxTitleLength = 200;
    public const int MaxContentLength = 100_000;
    public const int MaxIconLength = 16;

    public Guid Id { get; private set; }
    public string Title { get; private set; } = string.Empty;
    public string Content { get; private set; } = string.Empty;
    public string? Icon { get; private set; }
    public Guid? ParentId { get; private set; }
    public int SortOrder { get; private set; }
    public DateTime CreatedAtUtc { get; private set; }
    public DateTime UpdatedAtUtc { get; private set; }

    private DocPage()
    {
    }

    private DocPage(
        Guid id,
        string title,
        string content,
        string? icon,
        Guid? parentId,
        int sortOrder,
        DateTime createdAtUtc)
    {
        Id = id;
        Title = title;
        Content = content;
        Icon = icon;
        ParentId = parentId;
        SortOrder = sortOrder;
        CreatedAtUtc = createdAtUtc;
        UpdatedAtUtc = createdAtUtc;
    }

    public static DocPage Create(
        string title,
        string? content,
        string? icon,
        Guid? parentId,
        int sortOrder = 0)
    {
        var normalizedTitle = ValidateTitle(title);
        var normalizedContent = NormalizeContent(content);
        var normalizedIcon = NormalizeIcon(icon);

        return new DocPage(
            Guid.CreateVersion7(),
            normalizedTitle,
            normalizedContent,
            normalizedIcon,
            parentId,
            Math.Max(0, sortOrder),
            DateTime.UtcNow);
    }

    public void Update(string title, string? content, string? icon, Guid? parentId)
    {
        if (parentId == Id)
            throw new ArgumentException("A page cannot be its own parent.", nameof(parentId));

        Title = ValidateTitle(title);
        Content = NormalizeContent(content);
        Icon = NormalizeIcon(icon);
        ParentId = parentId;
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void SetSortOrder(int sortOrder)
    {
        SortOrder = Math.Max(0, sortOrder);
    }

    private static string ValidateTitle(string title)
    {
        if (string.IsNullOrWhiteSpace(title))
            throw new ArgumentException("Page title cannot be empty.", nameof(title));

        var trimmed = title.Trim();
        if (trimmed.Length > MaxTitleLength)
            throw new ArgumentException($"Page title cannot exceed {MaxTitleLength} characters.", nameof(title));

        return trimmed;
    }

    private static string NormalizeContent(string? content)
    {
        if (string.IsNullOrEmpty(content))
            return string.Empty;

        if (content.Length > MaxContentLength)
            throw new ArgumentException($"Page content cannot exceed {MaxContentLength} characters.", nameof(content));

        return content;
    }

    private static string? NormalizeIcon(string? icon)
    {
        if (string.IsNullOrWhiteSpace(icon))
            return null;

        var trimmed = icon.Trim();
        return trimmed.Length > MaxIconLength ? trimmed[..MaxIconLength] : trimmed;
    }
}
