using System.Net.Http.Headers;

namespace Api.Endpoints.MockServer;

public static class MockServerProxyExtensions
{
    public const string HttpClientName = "MockServerProxy";
    private const string TargetHeaderName = "X-MockServer-Target";

    private static readonly HashSet<string> HopByHopHeaders = new(StringComparer.OrdinalIgnoreCase)
    {
        "Connection",
        "Keep-Alive",
        "Proxy-Authenticate",
        "Proxy-Authorization",
        "TE",
        "Trailers",
        "Transfer-Encoding",
        "Upgrade",
        "Host",
        "Origin",
        "Referer",
        TargetHeaderName,
    };

    private static readonly HashSet<string> BlockedResponseHeaders = new(StringComparer.OrdinalIgnoreCase)
    {
        "Connection",
        "Keep-Alive",
        "Transfer-Encoding",
        "Upgrade",
        "Access-Control-Allow-Origin",
        "Access-Control-Allow-Methods",
        "Access-Control-Allow-Headers",
        "Access-Control-Allow-Credentials",
        "Access-Control-Expose-Headers",
        "Access-Control-Max-Age",
    };

    public static WebApplication MapMockServerProxy(this WebApplication app)
    {
        app.Map(
            "/api/mockserver-proxy/{**catchAll}",
            async (HttpContext context, IHttpClientFactory httpClientFactory, CancellationToken ct) =>
            {
                var rawTarget = context.Request.Headers[TargetHeaderName].FirstOrDefault()?.Trim();
                if (string.IsNullOrWhiteSpace(rawTarget) ||
                    !Uri.TryCreate(rawTarget.TrimEnd('/'), UriKind.Absolute, out var targetBaseUri) ||
                    (targetBaseUri.Scheme != Uri.UriSchemeHttp && targetBaseUri.Scheme != Uri.UriSchemeHttps))
                {
                    context.Response.StatusCode = StatusCodes.Status400BadRequest;
                    await context.Response.WriteAsync(
                        $"Valid '{TargetHeaderName}' header (http:// or https://) is required.",
                        ct);
                    return;
                }

                var catchAll = context.Request.RouteValues["catchAll"]?.ToString() ?? string.Empty;
                var queryString = context.Request.QueryString.HasValue
                    ? context.Request.QueryString.Value
                    : string.Empty;

                var targetUrl = $"{targetBaseUri.ToString().TrimEnd('/')}/{catchAll.TrimStart('/')}{queryString}";

                using var proxyRequest = new HttpRequestMessage(new HttpMethod(context.Request.Method), targetUrl);

                if (context.Request.ContentLength is > 0 ||
                    context.Request.Headers.ContainsKey("Transfer-Encoding"))
                {
                    proxyRequest.Content = new StreamContent(context.Request.Body);
                    if (!string.IsNullOrWhiteSpace(context.Request.ContentType) &&
                        MediaTypeHeaderValue.TryParse(context.Request.ContentType, out var mediaType))
                    {
                        proxyRequest.Content.Headers.ContentType = mediaType;
                    }
                }

                foreach (var header in context.Request.Headers)
                {
                    if (HopByHopHeaders.Contains(header.Key) ||
                        header.Key.Equals("Content-Type", StringComparison.OrdinalIgnoreCase) ||
                        header.Key.Equals("Content-Length", StringComparison.OrdinalIgnoreCase))
                    {
                        continue;
                    }

                    if (!proxyRequest.Headers.TryAddWithoutValidation(header.Key, header.Value.ToArray()))
                    {
                        proxyRequest.Content?.Headers.TryAddWithoutValidation(header.Key, header.Value.ToArray());
                    }
                }

                var client = httpClientFactory.CreateClient(HttpClientName);

                HttpResponseMessage upstreamResponse;
                try
                {
                    upstreamResponse = await client.SendAsync(
                        proxyRequest,
                        HttpCompletionOption.ResponseHeadersRead,
                        ct);
                }
                catch (HttpRequestException ex)
                {
                    context.Response.StatusCode = StatusCodes.Status502BadGateway;
                    await context.Response.WriteAsync(
                        $"Unable to reach MockServer ({targetBaseUri}): {ex.Message}",
                        ct);
                    return;
                }
                catch (TaskCanceledException) when (!ct.IsCancellationRequested)
                {
                    context.Response.StatusCode = StatusCodes.Status504GatewayTimeout;
                    await context.Response.WriteAsync(
                        $"Timed out waiting for MockServer ({targetBaseUri}).",
                        ct);
                    return;
                }

                using (upstreamResponse)
                {
                    context.Response.StatusCode = (int)upstreamResponse.StatusCode;

                    foreach (var header in upstreamResponse.Headers)
                    {
                        if (!BlockedResponseHeaders.Contains(header.Key))
                        {
                            context.Response.Headers[header.Key] = header.Value.ToArray();
                        }
                    }

                    foreach (var header in upstreamResponse.Content.Headers)
                    {
                        if (!BlockedResponseHeaders.Contains(header.Key))
                        {
                            context.Response.Headers[header.Key] = header.Value.ToArray();
                        }
                    }

                    await upstreamResponse.Content.CopyToAsync(context.Response.Body, ct);
                }
            });

        return app;
    }
}
