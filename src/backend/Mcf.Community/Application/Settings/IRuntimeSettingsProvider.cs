using Ardalis.Result;

namespace Application.Settings;

public interface IRuntimeSettingsProvider
{
    RuntimeSettings Current { get; }
    string SettingsFilePath { get; }
    string BaseDirectory { get; }
    RuntimeSettingsSnapshot GetSnapshot();
    Task<Result<RuntimeSettingsSnapshot>> UpdateAsync(RuntimeSettings settings, CancellationToken cancellationToken = default);
    Task<RuntimeSettingsSnapshot> ReloadAsync(CancellationToken cancellationToken = default);
    Task<RuntimeSettingsSnapshot> ResetToDefaultsAsync(CancellationToken cancellationToken = default);
}
