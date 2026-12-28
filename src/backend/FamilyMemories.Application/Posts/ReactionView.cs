using FamilyMemories.Domain.Posts;

namespace FamilyMemories.Application.Posts;

/// <summary>
/// Who chose which reaction.
/// </summary>
/// <param name="Name">The current name, also of a person whose access was revoked (SPEC-007 FR-717).</param>
public sealed record ReactionView(string Name, ReactionKind Kind);
