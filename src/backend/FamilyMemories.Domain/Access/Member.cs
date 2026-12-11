namespace FamilyMemories.Domain.Access;

/// <summary>
/// The Admin, or a person who enters with a personal link (SPEC-004).
/// </summary>
public sealed class Member
{
    public const int MAX_NAME_LENGTH = 60;
    public const int MIN_PASSWORD_LENGTH = 12;

    private Member(Guid id, string name, MemberRole role, DateTimeOffset createdAt)
    {
        Id = id;
        Name = name;
        Role = role;
        CreatedAt = createdAt;
        AccessChangedAt = createdAt;
    }

    public static Member CreatePerson(string name, byte[] linkHash, DateTimeOffset now)
    {
        return new Member(Guid.CreateVersion7(now), NormalizeName(name), MemberRole.Member, now)
        {
            LinkHash = linkHash,
        };
    }

    public static Member CreateAdmin(string username, string passwordHash, DateTimeOffset now)
    {
        var name = NormalizeName(username);
        return new Member(Guid.CreateVersion7(now), name, MemberRole.Admin, now)
        {
            Username = name,
            PasswordHash = passwordHash,
        };
    }

    public Guid Id { get; private set; }

    public string Name { get; private set; }

    public MemberRole Role { get; private set; }

    /// <summary>
    /// The hash of the link's code. Empty for the Admin, and for a person whose access was revoked.
    /// </summary>
    public byte[]? LinkHash { get; private set; }

    public string? Username { get; private set; }

    public string? PasswordHash { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    /// <summary>
    /// When the link, or the Admin's password, was last created, replaced or revoked. Sessions started before this
    /// no longer count.
    /// </summary>
    public DateTimeOffset AccessChangedAt { get; private set; }

    /// <summary>
    /// When the current link was first used.
    /// </summary>
    public DateTimeOffset? EnteredAt { get; private set; }

    public DateTimeOffset? LastUsedAt { get; private set; }

    public DateTimeOffset? RevokedAt { get; private set; }

    public PersonState State
    {
        get
        {
            if (RevokedAt is not null)
            {
                return PersonState.Revoked;
            }

            return EnteredAt is null ? PersonState.NeverEntered : PersonState.Active;
        }
    }

    public void Rename(string name)
    {
        Name = NormalizeName(name);
    }

    /// <summary>
    /// Replaces the username and password of the Admin.
    /// </summary>
    public void ReplaceCredentials(string username, string passwordHash, DateTimeOffset now)
    {
        Rename(username);
        Username = Name;
        PasswordHash = passwordHash;
        AccessChangedAt = now;
    }

    /// <summary>
    /// Gives a new link, and gives access back to a person who was revoked.
    /// </summary>
    public void ReplaceLink(byte[] linkHash, DateTimeOffset now)
    {
        LinkHash = linkHash;
        AccessChangedAt = now;
        EnteredAt = null;
        RevokedAt = null;
    }

    public void Revoke(DateTimeOffset now)
    {
        LinkHash = null;
        AccessChangedAt = now;
        RevokedAt = now;
    }

    public void RecordEntry(DateTimeOffset now)
    {
        EnteredAt ??= now;
        LastUsedAt = now;
    }

    private static string NormalizeName(string name)
    {
        var normalized = name.Trim();
        if (normalized.Length is 0 or > MAX_NAME_LENGTH)
        {
            throw new InvalidNameException();
        }

        return normalized;
    }
}
