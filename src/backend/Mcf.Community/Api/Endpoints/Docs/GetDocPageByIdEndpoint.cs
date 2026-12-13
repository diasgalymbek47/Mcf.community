using Application.Docs;
using FastEndpoints;

namespace Api.Endpoints.Docs;

public sealed class GetDocPageByIdRequest
{
    public Guid Id { get; set; }
}

public sealed class GetDocPageByIdEndpoint(IDocPageService docService)
    : Endpoint<GetDocPageByIdRequest, DocPageResponse>
{
    public override void Configure()
    {
        Get("/api/docs/{Id:guid}");
        AllowAnonymous();
    }

    public override async Task HandleAsync(GetDocPageByIdRequest req, CancellationToken ct)
    {
        var result = await docService.GetByIdAsync(req.Id, ct);
        if (!result.IsSuccess)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        await Send.OkAsync(DocPageResponse.FromDto(result.Value), ct);
    }
}
