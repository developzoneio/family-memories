using System.Text.Json.Serialization;

namespace FamilyMemories.Api.Posts;

/// <param name="RequestId">From the page, the same one when it repeats the request (SPEC-007 plan DEC-705).</param>
/// <param name="Date">Only if the person chose one.</param>
public sealed record NewPostRequest(
    [property: JsonRequired] Guid RequestId, IReadOnlyList<Guid>? PhotoIds, string? Caption, DateOnly? Date);
