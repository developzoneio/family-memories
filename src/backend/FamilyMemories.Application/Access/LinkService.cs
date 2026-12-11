using FamilyMemories.Domain.Access;

namespace FamilyMemories.Application.Access;

/// <summary>
/// Lets a person in with their personal link (SPEC-004 US-401).
/// </summary>
public sealed class LinkService(IAccessStore store, SessionService sessions, SecretGenerator secrets)
{
    /// <returns>Who entered, and the value for the device's cookie.</returns>
    /// <exception cref="LinkRefusedException">The code is unknown, replaced or revoked.</exception>
    public async Task<(CurrentMember Member, string Token)> EnterAsync(
        string? code, string? previousToken, CancellationToken cancellationToken)
    {
        if (string.IsNullOrEmpty(code) == true)
        {
            throw new LinkRefusedException();
        }

        var member = await store.FindMemberByLinkAsync(secrets.Hash(code), cancellationToken)
            ?? throw new LinkRefusedException();

        var token = await sessions.StartAsync(member, previousToken, cancellationToken);
        return (new CurrentMember(member.Id, member.Name, member.Role), token);
    }
}
