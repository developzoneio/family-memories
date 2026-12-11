using FamilyMemories.Domain.Access;

namespace FamilyMemories.Application.Access;

/// <summary>
/// Starts, recognizes and ends the sessions of signed-in devices (SPEC-004 plan DEC-401).
/// </summary>
public sealed class SessionService(IAccessStore store, SecretGenerator secrets, TimeProvider clock)
{
    /// <summary>
    /// Starts a session and saves every pending change of the member with it.
    /// </summary>
    /// <param name="member">Who signed in.</param>
    /// <param name="previousToken">The session this device had before, which the new one replaces.</param>
    /// <returns>The value for the device's cookie.</returns>
    /// <exception cref="AccessChangedException">The member's access changed at this very moment.</exception>
    public async Task<string> StartAsync(Member member, string? previousToken, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        await store.DeleteExpiredSessionsAsync(now, cancellationToken);
        await EndAsync(previousToken, cancellationToken);

        var token = secrets.CreateSessionValue();
        member.RecordEntry(now);
        store.Add(Session.Start(member, token.Hash, now));
        try
        {
            await store.SaveChangesAsync(cancellationToken);
        }
        catch (MemberChangedException)
        {
            throw new AccessChangedException();
        }

        return token.Value;
    }

    /// <returns>The session, or <c>null</c> when the session does not exist or no longer counts.</returns>
    public async Task<RecognizedSession?> FindAsync(string token, CancellationToken cancellationToken)
    {
        var found = await store.FindSessionAsync(secrets.Hash(token), cancellationToken);
        if (found is not var (session, member))
        {
            return null;
        }

        var now = clock.GetUtcNow();
        if (session.IsValidFor(member, now) == false)
        {
            return null;
        }

        var isUseRecordingDue = session.IsUseRecordingDue(now);
        if (isUseRecordingDue == true)
        {
            await store.RecordUseAsync(session, now, cancellationToken);
        }

        return new RecognizedSession(new CurrentMember(member.Id, member.Name, member.Role), isUseRecordingDue);
    }

    public async Task EndAsync(string? token, CancellationToken cancellationToken)
    {
        if (string.IsNullOrEmpty(token) == false)
        {
            await store.DeleteSessionAsync(secrets.Hash(token), cancellationToken);
        }
    }
}
