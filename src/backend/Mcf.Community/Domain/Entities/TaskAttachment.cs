namespace Domain.Entities;

public class TaskAttachment
{
    public const int MaxFileNameLength = 255;
    public const int MaxContentTypeLength = 150;

    public Guid Id { get; private set; }
    public Guid TaskItemId { get; private set; }
    public string FileName { get; private set; } = string.Empty;
    public string StoredFileName { get; private set; } = string.Empty;
    public string ContentType { get; private set; } = string.Empty;
    public long SizeBytes { get; private set; }
    public DateTime UploadedAtUtc { get; private set; }

    private TaskAttachment()
    {
    }

    private TaskAttachment(
        Guid id,
        Guid taskItemId,
        string fileName,
        string storedFileName,
        string contentType,
        long sizeBytes,
        DateTime uploadedAtUtc)
    {
        Id = id;
        TaskItemId = taskItemId;
        FileName = fileName;
        StoredFileName = storedFileName;
        ContentType = contentType;
        SizeBytes = sizeBytes;
        UploadedAtUtc = uploadedAtUtc;
    }

    internal static TaskAttachment Create(
        Guid taskItemId,
        string fileName,
        string storedFileName,
        string contentType,
        long sizeBytes)
    {
        if (taskItemId == Guid.Empty)
            throw new ArgumentException("TaskItemId cannot be empty.", nameof(taskItemId));

        if (string.IsNullOrWhiteSpace(fileName))
            throw new ArgumentException("File name cannot be empty.", nameof(fileName));

        if (string.IsNullOrWhiteSpace(storedFileName))
            throw new ArgumentException("Stored file name cannot be empty.", nameof(storedFileName));

        if (sizeBytes < 0)
            throw new ArgumentOutOfRangeException(nameof(sizeBytes), "File size cannot be negative.");

        var safeFileName = Path.GetFileName(fileName.Trim());
        if (safeFileName.Length > MaxFileNameLength)
            safeFileName = safeFileName[^MaxFileNameLength..];

        var safeContentType = string.IsNullOrWhiteSpace(contentType)
            ? "application/octet-stream"
            : contentType.Trim();
        if (safeContentType.Length > MaxContentTypeLength)
            safeContentType = safeContentType[..MaxContentTypeLength];

        return new TaskAttachment(
            Guid.CreateVersion7(),
            taskItemId,
            safeFileName,
            storedFileName.Trim(),
            safeContentType,
            sizeBytes,
            DateTime.UtcNow);
    }
}
