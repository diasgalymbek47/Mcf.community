using Application.Settings;
using FastEndpoints;

namespace Api.Endpoints.Settings;

public sealed class ReloadSettingsEndpoint(IRuntimeSettingsProvider settingsProvider)
    : EndpointWithoutRequest<RuntimeSettingsResponse>
{
    public override void Configure()
    {
        Post("/api/settings/reload");
        AllowAnonymous();
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var snapshot = await settingsProvider.ReloadAsync(ct);
        await Send.OkAsync(RuntimeSettingsResponse.FromSnapshot(snapshot), ct);
    }
}
