using Api.Endpoints.MockServer;
using Application;
using Application.Settings;
using FastEndpoints;
using Infrastructure;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration, builder.Environment.ContentRootPath);
builder.Services.AddFastEndpoints();

builder.Services.AddCors();
builder.Services.AddHttpClient(MockServerProxyExtensions.HttpClientName)
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
    {
        AllowAutoRedirect = false,
    });

var app = builder.Build();

await app.Services.ApplyDatabaseMigrationsAsync();

var settingsProvider = app.Services.GetRequiredService<IRuntimeSettingsProvider>();

app.UseCors(policy =>
{
    policy.SetIsOriginAllowed(origin =>
        {
            if (string.IsNullOrWhiteSpace(origin))
                return false;

            var allowedOrigins = settingsProvider.Current.Cors.AllowedOrigins;
            if (allowedOrigins.Contains("*", StringComparer.Ordinal))
                return true;

            var normalized = origin.TrimEnd('/');
            return allowedOrigins.Any(o =>
                string.Equals(o.TrimEnd('/'), normalized, StringComparison.OrdinalIgnoreCase));
        })
        .AllowAnyHeader()
        .AllowAnyMethod()
        .WithExposedHeaders("Location");
});

app.UseFastEndpoints();
app.MapMockServerProxy();

app.Run();
