using System.Text.Json.Serialization;

namespace FamilyMemories.Api.Posts;

/// <param name="RequestId">From the page, the same one when it repeats the request (SPEC-007 plan DEC-705).</param>
public sealed record NewCommentRequest([property: JsonRequired] Guid RequestId, string? Text);
