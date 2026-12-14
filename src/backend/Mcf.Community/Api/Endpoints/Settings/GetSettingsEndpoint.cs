using Application.Settings;
using FastEndpoints;

namespace Api.Endpoints.Settings;

public sealed class GetSettingsEndpoint(IRuntimeSettingsProvider settingsProvider)
    : EndpointWithoutRequest<RuntimeSettingsResponse>
{
    public override void Configure()
    {
        Get("/api/settings");
        AllowAnonymous();
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var snapshot = settingsProvider.GetSnapshot();
        await Send.OkAsync(RuntimeSettingsResponse.FromSnapshot(snapshot), ct);
    }
}
