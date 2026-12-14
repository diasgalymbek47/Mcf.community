using Application.Settings;

namespace Api.Endpoints.Settings;

public sealed record RuntimeSettingsResponse(
    RuntimeSettings Settings,
    string FilePath,
    DateTime LastLoadedAtUtc)
{
    public static RuntimeSettingsResponse FromSnapshot(RuntimeSettingsSnapshot snapshot) =>
        new(snapshot.Settings, snapshot.FilePath, snapshot.LastLoadedAtUtc);
}
