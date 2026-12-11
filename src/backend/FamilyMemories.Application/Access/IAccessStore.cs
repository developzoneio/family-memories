using FamilyMemories.Domain.Access;

namespace FamilyMemories.Application.Access;

/// <summary>
/// The members and sessions in the database.
/// </summary>
public interface IAccessStore
{
    Task<Member?> FindMemberByLinkAsync(byte[] linkHash, CancellationToken cancellationToken);

    Task<(Session Session, Member Member)?> FindSessionAsync(byte[] tokenHash, CancellationToken cancellationToken);

    void Add(Session session);

    /// <exception cref="AccessChangedException">A member's access changed after it was read.</exception>
    Task SaveChangesAsync(CancellationToken cancellationToken);

    // The methods below act on the database at once, without SaveChangesAsync. They change nothing when the session was
    // deleted meanwhile, so they can never bring back a revoked one.
    Task RecordUseAsync(Session session, DateTimeOffset now, CancellationToken cancellationToken);

    Task DeleteSessionAsync(byte[] tokenHash, CancellationToken cancellationToken);

    Task DeleteExpiredSessionsAsync(DateTimeOffset now, CancellationToken cancellationToken);
}
