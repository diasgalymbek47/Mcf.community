using System.Text.Json;
using Application.Settings;
using Ardalis.Result;
using Microsoft.Extensions.Configuration;

namespace Infrastructure.Settings;

public sealed class FileRuntimeSettingsProvider : IRuntimeSettingsProvider, IDisposable
{
    private static readonly JsonSerializerOptions SerializerOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        WriteIndented = true,
    };

    private readonly Lock _sync = new();
    private readonly SemaphoreSlim _writeLock = new(1, 1);
    private readonly FileSystemWatcher? _watcher;
    private readonly Timer _debounceTimer;

    private RuntimeSettings _current;
    private DateTime _lastLoadedAtUtc;
    private long _suppressWatcherUntilTicks;
    private bool _disposed;

    public string SettingsFilePath { get; }
    public string BaseDirectory { get; }

    public RuntimeSettings Current
    {
        get
        {
            lock (_sync)
            {
                return _current;
            }
        }
    }

    public FileRuntimeSettingsProvider(IConfiguration configuration, string? contentRootPath = null)
    {
        SettingsFilePath = ResolveSettingsFilePath(configuration, contentRootPath);
        BaseDirectory = Path.GetDirectoryName(SettingsFilePath) ?? Directory.GetCurrentDirectory();

        _current = LoadOrInitializeFromDisk(configuration);
        _lastLoadedAtUtc = DateTime.UtcNow;

        _debounceTimer = new Timer(_ => ReloadFromDiskSafe(), null, Timeout.Infinite, Timeout.Infinite);
        _watcher = CreateWatcher();
    }

    public RuntimeSettingsSnapshot GetSnapshot()
    {
        lock (_sync)
        {
            return new RuntimeSettingsSnapshot(_current.Clone(), SettingsFilePath, _lastLoadedAtUtc);
        }
    }

    public async Task<Result<RuntimeSettingsSnapshot>> UpdateAsync(
        RuntimeSettings settings,
        CancellationToken cancellationToken = default)
    {
        if (settings is null)
            return Result<RuntimeSettingsSnapshot>.Invalid(new ValidationError("settings", "Settings payload is required."));

        var candidate = settings.Clone();
        candidate.Normalize();

        var validationErrors = candidate.Validate();
        if (validationErrors.Count > 0)
            return Result<RuntimeSettingsSnapshot>.Invalid(validationErrors);

        await _writeLock.WaitAsync(cancellationToken);
        try
        {
            await WriteToDiskAsync(candidate, cancellationToken);
            lock (_sync)
            {
                _current = candidate;
                _lastLoadedAtUtc = DateTime.UtcNow;
                return Result<RuntimeSettingsSnapshot>.Success(
                    new RuntimeSettingsSnapshot(_current.Clone(), SettingsFilePath, _lastLoadedAtUtc));
            }
        }
        finally
        {
            _writeLock.Release();
        }
    }

    public async Task<RuntimeSettingsSnapshot> ReloadAsync(CancellationToken cancellationToken = default)
    {
        await _writeLock.WaitAsync(cancellationToken);
        try
        {
            var loaded = await ReadFromDiskWithRetryAsync(cancellationToken);
            if (loaded is not null)
            {
                loaded.Normalize();
                if (loaded.Validate().Count == 0)
                {
                    lock (_sync)
                    {
                        _current = loaded;
                        _lastLoadedAtUtc = DateTime.UtcNow;
                    }
                }
            }

            return GetSnapshot();
        }
        finally
        {
            _writeLock.Release();
        }
    }

    public async Task<RuntimeSettingsSnapshot> ResetToDefaultsAsync(CancellationToken cancellationToken = default)
    {
        var defaults = RuntimeSettings.CreateDefault();
        defaults.Normalize();

        await _writeLock.WaitAsync(cancellationToken);
        try
        {
            await WriteToDiskAsync(defaults, cancellationToken);
            lock (_sync)
            {
                _current = defaults;
                _lastLoadedAtUtc = DateTime.UtcNow;
                return new RuntimeSettingsSnapshot(_current.Clone(), SettingsFilePath, _lastLoadedAtUtc);
            }
        }
        finally
        {
            _writeLock.Release();
        }
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        _watcher?.Dispose();
        _debounceTimer.Dispose();
        _writeLock.Dispose();
    }

    private static string ResolveSettingsFilePath(IConfiguration configuration, string? contentRootPath)
    {
        var baseRoot = contentRootPath ?? Directory.GetCurrentDirectory();

        var envPath = Environment.GetEnvironmentVariable("MCF_SETTINGS_PATH");
        if (!string.IsNullOrWhiteSpace(envPath))
        {
            return Path.IsPathRooted(envPath)
                ? envPath
                : Path.GetFullPath(envPath, baseRoot);
        }

        var configuredPath = configuration["Settings:FilePath"];
        if (!string.IsNullOrWhiteSpace(configuredPath))
        {
            return Path.IsPathRooted(configuredPath)
                ? configuredPath
                : Path.GetFullPath(configuredPath, baseRoot);
        }

        return Path.GetFullPath("backend-settings.json", baseRoot);
    }

    private RuntimeSettings LoadOrInitializeFromDisk(IConfiguration configuration)
    {
        if (File.Exists(SettingsFilePath))
        {
            try
            {
                var json = File.ReadAllText(SettingsFilePath);
                var parsed = JsonSerializer.Deserialize<RuntimeSettings>(json, SerializerOptions);
                if (parsed is not null)
                {
                    parsed.Normalize();
                    if (parsed.Validate().Count == 0)
                        return parsed;
                }
            }
            catch
            {
                // Fall back to defaults if file is malformed on startup
            }
        }

        var initial = BuildFallbackDefaults(configuration);
        initial.Normalize();

        try
        {
            var dir = Path.GetDirectoryName(SettingsFilePath);
            if (!string.IsNullOrEmpty(dir))
                Directory.CreateDirectory(dir);

            var json = JsonSerializer.Serialize(initial, SerializerOptions);
            File.WriteAllText(SettingsFilePath, json);
        }
        catch
        {
            // Keep in-memory defaults even if directory is read-only
        }

        return initial;
    }

    private static RuntimeSettings BuildFallbackDefaults(IConfiguration configuration)
    {
        var defaults = RuntimeSettings.CreateDefault();

        var legacyConn = configuration.GetConnectionString("DefaultConnection");
        if (!string.IsNullOrWhiteSpace(legacyConn))
            defaults.Database.ConnectionString = legacyConn;

        var legacyAttachments = configuration["Storage:AttachmentsPath"];
        if (!string.IsNullOrWhiteSpace(legacyAttachments))
            defaults.Storage.AttachmentsPath = legacyAttachments;

        var legacyOrigins = configuration
            .GetSection("Cors:AllowedOrigins")
            .GetChildren()
            .Select(c => c.Value)
            .Where(v => !string.IsNullOrWhiteSpace(v))
            .Select(v => v!)
            .ToArray();
        if (legacyOrigins.Length > 0)
            defaults.Cors.AllowedOrigins = [.. legacyOrigins];

        return defaults;
    }

    private FileSystemWatcher? CreateWatcher()
    {
        var directory = Path.GetDirectoryName(SettingsFilePath);
        var fileName = Path.GetFileName(SettingsFilePath);
        if (string.IsNullOrWhiteSpace(directory) || string.IsNullOrWhiteSpace(fileName))
            return null;

        if (!Directory.Exists(directory))
            Directory.CreateDirectory(directory);

        var watcher = new FileSystemWatcher(directory, fileName)
        {
            NotifyFilter = NotifyFilters.LastWrite | NotifyFilters.Size | NotifyFilters.FileName | NotifyFilters.CreationTime,
            EnableRaisingEvents = true,
        };

        watcher.Changed += OnFileChanged;
        watcher.Created += OnFileChanged;
        watcher.Renamed += OnFileChanged;

        return watcher;
    }

    private void OnFileChanged(object sender, FileSystemEventArgs e)
    {
        if (_disposed) return;
        if (DateTime.UtcNow.Ticks < Interlocked.Read(ref _suppressWatcherUntilTicks))
            return;

        try
        {
            _debounceTimer.Change(150, Timeout.Infinite);
        }
        catch (ObjectDisposedException)
        {
            // Ignored during shutdown
        }
    }

    private void ReloadFromDiskSafe()
    {
        if (_disposed) return;

        try
        {
            var loaded = ReadFromDiskWithRetryAsync(CancellationToken.None).GetAwaiter().GetResult();
            if (loaded is null) return;

            loaded.Normalize();
            if (loaded.Validate().Count > 0) return;

            lock (_sync)
            {
                _current = loaded;
                _lastLoadedAtUtc = DateTime.UtcNow;
            }
        }
        catch
        {
            // Keep last known valid settings if file is mid-edit or temporarily invalid JSON
        }
    }

    private async Task<RuntimeSettings?> ReadFromDiskWithRetryAsync(CancellationToken cancellationToken)
    {
        for (var attempt = 0; attempt < 5; attempt++)
        {
            try
            {
                if (!File.Exists(SettingsFilePath))
                    return null;

                await using var stream = new FileStream(
                    SettingsFilePath,
                    FileMode.Open,
                    FileAccess.Read,
                    FileShare.ReadWrite);

                return await JsonSerializer.DeserializeAsync<RuntimeSettings>(
                    stream,
                    SerializerOptions,
                    cancellationToken);
            }
            catch (IOException) when (attempt < 4)
            {
                await Task.Delay(60 * (attempt + 1), cancellationToken);
            }
        }

        return null;
    }

    private async Task WriteToDiskAsync(RuntimeSettings settings, CancellationToken cancellationToken)
    {
        var directory = Path.GetDirectoryName(SettingsFilePath);
        if (!string.IsNullOrEmpty(directory))
            Directory.CreateDirectory(directory);

        Interlocked.Exchange(
            ref _suppressWatcherUntilTicks,
            DateTime.UtcNow.AddMilliseconds(500).Ticks);

        var json = JsonSerializer.Serialize(settings, SerializerOptions);
        var tempPath = $"{SettingsFilePath}.{Guid.NewGuid():N}.tmp";

        try
        {
            await File.WriteAllTextAsync(tempPath, json, cancellationToken);
            File.Move(tempPath, SettingsFilePath, overwrite: true);
        }
        finally
        {
            if (File.Exists(tempPath))
            {
                try { File.Delete(tempPath); } catch { /* ignore */ }
            }
        }
    }
}
