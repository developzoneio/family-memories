using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// There is no such post, or it was deleted.
/// </summary>
public sealed class PostNotFoundException(Guid id)
    : NotFoundException($"There is no post {id}."), ICodedException
{
    public string Code => "post_not_found";
}
