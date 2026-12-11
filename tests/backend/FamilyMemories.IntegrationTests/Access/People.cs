using FamilyMemories.Domain.Access;
using FamilyMemories.IntegrationTests.Infrastructure;

namespace FamilyMemories.IntegrationTests.Access;

/// <summary>
/// Prepares people in the database of a test.
/// </summary>
public sealed class People(MigratedDatabase database, TimeProvider clock)
{
    private readonly SecretGenerator _secrets = new();

    public async Task<(Guid Id, string Code)> AddAsync()
    {
        var secret = _secrets.CreateLinkCode();
        var person = Member.CreatePerson("Tester", secret.Hash, clock.GetUtcNow());
        await using var context = database.CreateContext();
        context.Members.Add(person);
        await context.SaveChangesAsync(TestContext.Current.CancellationToken);
        return (person.Id, secret.Value);
    }

    public async Task<Member> GetAsync(Guid id)
    {
        await using var context = database.CreateContext();
        return (await context.Members.FindAsync([id], TestContext.Current.CancellationToken))!;
    }

    public Task RevokeAsync(Guid id)
    {
        return ChangeAsync(id, person => person.Revoke(clock.GetUtcNow()));
    }

    public async Task<string> ReplaceLinkAsync(Guid id)
    {
        var secret = _secrets.CreateLinkCode();
        await ChangeAsync(id, person => person.ReplaceLink(secret.Hash, clock.GetUtcNow()));
        return secret.Value;
    }

    private async Task ChangeAsync(Guid id, Action<Member> change)
    {
        await using var context = database.CreateContext();
        change((await context.Members.FindAsync([id], TestContext.Current.CancellationToken))!);
        await context.SaveChangesAsync(TestContext.Current.CancellationToken);
    }
}
