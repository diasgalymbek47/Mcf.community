using Application.Settings;
using FastEndpoints;

namespace Api.Endpoints.Settings;

public sealed class ResetSettingsEndpoint(IRuntimeSettingsProvider settingsProvider)
    : EndpointWithoutRequest<RuntimeSettingsResponse>
{
    public override void Configure()
    {
        Post("/api/settings/reset");
        AllowAnonymous();
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var snapshot = await settingsProvider.ResetToDefaultsAsync(ct);
        await Send.OkAsync(RuntimeSettingsResponse.FromSnapshot(snapshot), ct);
    }
}
