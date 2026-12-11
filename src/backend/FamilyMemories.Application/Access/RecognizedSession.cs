namespace FamilyMemories.Application.Access;

/// <param name="Member">Who is making the request.</param>
/// <param name="IsUseRecorded">Whether this request extended the session, so the cookie must last longer too.</param>
public sealed record RecognizedSession(CurrentMember Member, bool IsUseRecorded);
