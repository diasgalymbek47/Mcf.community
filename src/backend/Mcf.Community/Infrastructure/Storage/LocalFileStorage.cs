using Application.Abstractions;
using Application.Settings;

namespace Infrastructure.Storage;

public sealed class LocalFileStorage(IRuntimeSettingsProvider settingsProvider) : IFileStorage
{
    private string ResolveRootPath()
    {
        var configuredPath = Environment.ExpandEnvironmentVariables(settingsProvider.Current.Storage.AttachmentsPath);
        var rootPath = Path.IsPathRooted(configuredPath)
            ? Path.GetFullPath(configuredPath)
            : Path.GetFullPath(configuredPath, settingsProvider.BaseDirectory);

        Directory.CreateDirectory(rootPath);
        return rootPath;
    }

    public async Task<string> SaveAsync(
        Stream content,
        string originalFileName,
        CancellationToken cancellationToken = default)
    {
        var rootPath = ResolveRootPath();

        var extension = Path.GetExtension(Path.GetFileName(originalFileName));
        var storedFileName = $"{Guid.CreateVersion7():N}{extension}";
        var fullPath = Path.Combine(rootPath, storedFileName);

        await using var fileStream = new FileStream(
            fullPath,
            FileMode.CreateNew,
            FileAccess.Write,
            FileShare.None,
            bufferSize: 81920,
            useAsync: true);

        await content.CopyToAsync(fileStream, cancellationToken);
        return storedFileName;
    }

    public Task<Stream?> OpenReadAsync(string storedFileName, CancellationToken cancellationToken = default)
    {
        var rootPath = ResolveRootPath();
        var safeName = Path.GetFileName(storedFileName);
        var fullPath = Path.Combine(rootPath, safeName);

        if (!File.Exists(fullPath))
            return Task.FromResult<Stream?>(null);

        Stream stream = new FileStream(
            fullPath,
            FileMode.Open,
            FileAccess.Read,
            FileShare.Read,
            bufferSize: 81920,
            useAsync: true);

        return Task.FromResult<Stream?>(stream);
    }

    public Task DeleteAsync(string storedFileName, CancellationToken cancellationToken = default)
    {
        var rootPath = ResolveRootPath();
        var safeName = Path.GetFileName(storedFileName);
        var fullPath = Path.Combine(rootPath, safeName);

        if (File.Exists(fullPath))
        {
            File.Delete(fullPath);
        }

        return Task.CompletedTask;
    }
}
