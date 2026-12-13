using Application.TaskTags;

namespace Api.Endpoints.TaskTags;

public sealed record TaskTagResponse(Guid Id, string Name)
{
    public static TaskTagResponse FromDto(TaskTagDto dto) => new(dto.Id, dto.Name);
}
