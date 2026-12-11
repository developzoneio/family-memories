namespace FamilyMemories.Domain.Access;

/// <summary>
/// One signed-in device (SPEC-004 plan DEC-401).
/// </summary>
public sealed class Session
{
    public static readonly TimeSpan MemberLifetime = TimeSpan.FromDays(90);
    public static readonly TimeSpan AdminLifetime = TimeSpan.FromDays(7);

    // Spares the database a write on every request
    private static readonly TimeSpan _useRecordingInterval = TimeSpan.FromMinutes(5);

    private Session(Guid id, Guid memberId, byte[] tokenHash, DateTimeOffset createdAt)
    {
        Id = id;
        MemberId = memberId;
        TokenHash = tokenHash;
        CreatedAt = createdAt;
        LastUsedAt = createdAt;
    }

    public static TimeSpan GetLifetime(MemberRole role)
    {
        return role == MemberRole.Admin ? AdminLifetime : MemberLifetime;
    }

    public static Session Start(Member member, byte[] tokenHash, DateTimeOffset now)
    {
        return new Session(Guid.CreateVersion7(now), member.Id, tokenHash, now);
    }

    public Guid Id { get; private set; }

    public Guid MemberId { get; private set; }

    public byte[] TokenHash { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset LastUsedAt { get; private set; }

    /// <summary>
    /// Whether this session still lets its member in.
    /// </summary>
    public bool IsValidFor(Member member, DateTimeOffset now)
    {
        return member.RevokedAt is null
            && CreatedAt >= member.AccessChangedAt
            && now - LastUsedAt < GetLifetime(member.Role);
    }

    public bool IsUseRecordingDue(DateTimeOffset now)
    {
        return now - LastUsedAt >= _useRecordingInterval;
    }
}
