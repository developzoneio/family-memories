using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// The person already made a post with this request ID, but with other content. The post may have been changed since.
/// </summary>
public sealed class RequestReusedException(Guid postId)
    : ConflictException($"The request already made post {postId} with other content."), ICodedException
{
    public string Code => "request_reused";
}
