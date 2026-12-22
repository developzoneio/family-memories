using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Domain.Posts;

/// <summary>
/// The date chosen for a post has not begun in Vietnam.
/// </summary>
public sealed class DateInFutureException()
    : ValidationException("The date of a post cannot be in the future."), ICodedException
{
    public string Code => "date_in_future";
}
