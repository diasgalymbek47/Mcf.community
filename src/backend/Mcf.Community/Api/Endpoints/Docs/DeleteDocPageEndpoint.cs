using Application.Docs;
using FastEndpoints;

namespace Api.Endpoints.Docs;

public sealed class DeleteDocPageRequest
{
    public Guid Id { get; set; }
}

public sealed class DeleteDocPageEndpoint(IDocPageService docService)
    : Endpoint<DeleteDocPageRequest>
{
    public override void Configure()
    {
        Delete("/api/docs/{Id:guid}");
        AllowAnonymous();
    }

    public override async Task HandleAsync(DeleteDocPageRequest req, CancellationToken ct)
    {
        var result = await docService.DeleteAsync(req.Id, ct);
        if (!result.IsSuccess)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        await Send.NoContentAsync(ct);
    }
}
