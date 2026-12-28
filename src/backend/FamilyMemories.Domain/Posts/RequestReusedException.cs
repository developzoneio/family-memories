using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// The person already made a post or a comment with this request ID, but with other content. A post may have been
/// changed since.
/// </summary>
public sealed class RequestReusedException(Guid existingId)
    : ConflictException($"The request already made {existingId} with other content."), ICodedException
{
    public string Code => "request_reused";
}
