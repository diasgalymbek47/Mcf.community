using Ardalis.Result;

namespace Application.Settings;

public sealed class RuntimeSettings
{
    public StorageSettings Storage { get; set; } = new();
    public DatabaseSettings Database { get; set; } = new();
    public CorsSettings Cors { get; set; } = new();

    public static RuntimeSettings CreateDefault() => new();

    public RuntimeSettings Clone() => new()
    {
        Storage = new StorageSettings
        {
            AttachmentsPath = Storage.AttachmentsPath,
            MaxAttachmentSizeMb = Storage.MaxAttachmentSizeMb,
        },
        Database = new DatabaseSettings
        {
            ConnectionString = Database.ConnectionString,
        },
        Cors = new CorsSettings
        {
            AllowedOrigins = [.. Cors.AllowedOrigins],
        },
    };

    public List<ValidationError> Validate()
    {
        var errors = new List<ValidationError>();

        if (string.IsNullOrWhiteSpace(Storage.AttachmentsPath))
            errors.Add(new ValidationError("storage.attachmentsPath", "Attachments path cannot be empty."));

        if (Storage.MaxAttachmentSizeMb is < 1 or > 1024)
            errors.Add(new ValidationError("storage.maxAttachmentSizeMb", "Max attachment size must be between 1 and 1024 MB."));

        if (string.IsNullOrWhiteSpace(Database.ConnectionString))
            errors.Add(new ValidationError("database.connectionString", "Database connection string cannot be empty."));

        if (Cors.AllowedOrigins is null)
        {
            errors.Add(new ValidationError("cors.allowedOrigins", "CORS allowed origins list cannot be null."));
        }
        else
        {
            foreach (var origin in Cors.AllowedOrigins)
            {
                if (origin != "*" && !IsValidHttpUrl(origin))
                {
                    errors.Add(new ValidationError("cors.allowedOrigins", $"Invalid CORS origin '{origin}'. Use '*' or a valid http(s):// origin."));
                    break;
                }
            }
        }

        return errors;
    }

    public void Normalize()
    {
        Storage ??= new StorageSettings();
        Database ??= new DatabaseSettings();
        Cors ??= new CorsSettings();

        Storage.AttachmentsPath = (Storage.AttachmentsPath ?? string.Empty).Trim();
        Database.ConnectionString = (Database.ConnectionString ?? string.Empty).Trim();

        Cors.AllowedOrigins = (Cors.AllowedOrigins ?? [])
            .Select(o => o.Trim().TrimEnd('/'))
            .Where(o => !string.IsNullOrWhiteSpace(o))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    private static bool IsValidHttpUrl(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return false;
        return Uri.TryCreate(value.Trim(), UriKind.Absolute, out var uri) &&
               (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);
    }
}

public sealed class StorageSettings
{
    public string AttachmentsPath { get; set; } = "%USERPROFILE%/Desktop/DB/Attachments";
    public int MaxAttachmentSizeMb { get; set; } = 25;
}

public sealed class DatabaseSettings
{
    public string ConnectionString { get; set; } = "Data Source=%USERPROFILE%/Desktop/DB/McfCommunityDb.db";
}

public sealed class CorsSettings
{
    public List<string> AllowedOrigins { get; set; } =
    [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000"
    ];
}

public sealed record RuntimeSettingsSnapshot(
    RuntimeSettings Settings,
    string FilePath,
    DateTime LastLoadedAtUtc);
