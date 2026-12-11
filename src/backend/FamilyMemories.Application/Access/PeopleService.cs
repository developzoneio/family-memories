using FamilyMemories.Domain.Access;

namespace FamilyMemories.Application.Access;

/// <summary>
/// Lets the Admin decide who may enter (SPEC-004 US-402, US-403). It never touches the Admin.
/// </summary>
public sealed class PeopleService(IAccessStore store, SecretGenerator secrets, TimeProvider clock)
{
    public Task<IReadOnlyList<Member>> ListAsync(CancellationToken cancellationToken)
    {
        return store.ListPeopleAsync(cancellationToken);
    }

    /// <returns>The new person, and the code of their link, which cannot be read again later.</returns>
    /// <exception cref="InvalidNameException">The name is empty or too long.</exception>
    public async Task<(Guid Id, string Code)> AddAsync(string name, CancellationToken cancellationToken)
    {
        var code = secrets.CreateLinkCode();
        var person = Member.CreatePerson(name, code.Hash, clock.GetUtcNow());
        store.Add(person);
        await store.SaveChangesAsync(cancellationToken);
        return (person.Id, code.Value);
    }

    /// <exception cref="PersonNotFoundException">There is no such person.</exception>
    /// <exception cref="InvalidNameException">The name is empty or too long.</exception>
    /// <exception cref="MemberChangedException">The person was changed at the same moment.</exception>
    public async Task RenameAsync(Guid id, string name, CancellationToken cancellationToken)
    {
        var person = await FindAsync(id, cancellationToken);
        person.Rename(name);
        await store.SaveChangesAsync(cancellationToken);
    }

    /// <summary>
    /// Gives a new link, which also gives access back. The old link and every device of the person stop working.
    /// </summary>
    /// <returns>The code of the link, which cannot be read again later.</returns>
    /// <exception cref="PersonNotFoundException">There is no such person.</exception>
    /// <exception cref="MemberChangedException">The person was changed at the same moment.</exception>
    public async Task<string> ReplaceLinkAsync(Guid id, CancellationToken cancellationToken)
    {
        var person = await FindAsync(id, cancellationToken);
        var code = secrets.CreateLinkCode();
        person.ReplaceLink(code.Hash, clock.GetUtcNow());
        await store.SaveChangesAndEndSessionsAsync(person, cancellationToken);
        return code.Value;
    }

    /// <exception cref="PersonNotFoundException">There is no such person.</exception>
    /// <exception cref="MemberChangedException">The person was changed at the same moment.</exception>
    public async Task RevokeAsync(Guid id, CancellationToken cancellationToken)
    {
        var person = await FindAsync(id, cancellationToken);
        person.Revoke(clock.GetUtcNow());
        await store.SaveChangesAndEndSessionsAsync(person, cancellationToken);
    }

    private async Task<Member> FindAsync(Guid id, CancellationToken cancellationToken)
    {
        return await store.FindPersonAsync(id, cancellationToken) ?? throw new PersonNotFoundException(id);
    }
}
