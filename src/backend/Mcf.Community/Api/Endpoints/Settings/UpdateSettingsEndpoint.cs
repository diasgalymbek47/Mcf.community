using Application.Settings;
using FastEndpoints;
using Infrastructure;

namespace Api.Endpoints.Settings;

public sealed class UpdateSettingsEndpoint(
    IRuntimeSettingsProvider settingsProvider,
    IServiceProvider serviceProvider)
    : Endpoint<RuntimeSettings, RuntimeSettingsResponse>
{
    public override void Configure()
    {
        Put("/api/settings");
        AllowAnonymous();
    }

    public override async Task HandleAsync(RuntimeSettings req, CancellationToken ct)
    {
        var previousConnectionString = settingsProvider.Current.Database.ConnectionString;
        var result = await settingsProvider.UpdateAsync(req, ct);
        if (!result.IsSuccess)
        {
            foreach (var error in result.ValidationErrors)
                AddError(error.Identifier ?? "settings", error.ErrorMessage);

            await Send.ErrorsAsync(StatusCodes.Status400BadRequest, ct);
            return;
        }

        if (!string.Equals(
                previousConnectionString,
                result.Value.Settings.Database.ConnectionString,
                StringComparison.OrdinalIgnoreCase))
        {
            await serviceProvider.ApplyDatabaseMigrationsAsync(ct);
        }

        await Send.OkAsync(RuntimeSettingsResponse.FromSnapshot(result.Value), ct);
    }
}
