using FamilyMemories.Domain.Access;

namespace FamilyMemories.Application.Access;

/// <summary>
/// The members and sessions in the database.
/// </summary>
public interface IAccessStore
{
    Task<Member?> FindMemberByLinkAsync(byte[] linkHash, CancellationToken cancellationToken);

    Task<Member?> FindAdminAsync(CancellationToken cancellationToken);

    /// <returns>The person, or <c>null</c> when there is none or when it is the Admin.</returns>
    Task<Member?> FindPersonAsync(Guid id, CancellationToken cancellationToken);

    /// <returns>Everyone but the Admin, in the order they were added.</returns>
    Task<IReadOnlyList<Member>> ListPeopleAsync(CancellationToken cancellationToken);

    Task<(Session Session, Member Member)?> FindSessionAsync(byte[] tokenHash, CancellationToken cancellationToken);

    void Add(Member member);

    void Add(Session session);

    /// <exception cref="MemberChangedException">A member's access changed after it was read.</exception>
    Task SaveChangesAsync(CancellationToken cancellationToken);

    /// <summary>
    /// Saves the changes and signs out every device of the member, both or neither.
    /// </summary>
    /// <exception cref="MemberChangedException">A member's access changed after it was read.</exception>
    Task SaveChangesAndEndSessionsAsync(Member member, CancellationToken cancellationToken);

    // The methods below act on the database at once, without SaveChangesAsync. They change nothing when the session was
    // deleted meanwhile, so they can never bring back a revoked one.
    Task RecordUseAsync(Session session, DateTimeOffset now, CancellationToken cancellationToken);

    Task DeleteSessionAsync(byte[] tokenHash, CancellationToken cancellationToken);

    Task DeleteExpiredSessionsAsync(DateTimeOffset now, CancellationToken cancellationToken);
}
