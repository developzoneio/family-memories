using FamilyMemories.Domain.Access;

namespace FamilyMemories.Application.Access;

/// <summary>
/// Who is making the request.
/// </summary>
public sealed record CurrentMember(Guid Id, string Name, MemberRole Role);
