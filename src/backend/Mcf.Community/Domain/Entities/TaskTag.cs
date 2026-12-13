namespace Domain.Entities;

public class TaskTag
{
    public const int MaxNameLength = 100;

    public Guid Id { get; private set; }
    public string Name { get; private set; } = string.Empty;

    private TaskTag()
    {
    }

    private TaskTag(Guid id, string name)
    {
        Id = id;
        Name = name;
    }

    public static TaskTag Create(string name)
    {
        var normalizedName = ValidateName(name);
        return new TaskTag(Guid.CreateVersion7(), normalizedName);
    }

    public void Rename(string name)
    {
        Name = ValidateName(name);
    }

    private static string ValidateName(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new ArgumentException("Tag name cannot be empty.", nameof(name));

        var trimmed = name.Trim();
        if (trimmed.Length > MaxNameLength)
            throw new ArgumentException($"Tag name cannot exceed {MaxNameLength} characters.", nameof(name));

        return trimmed;
    }
}
