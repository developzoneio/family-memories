using FamilyMemories.Application.Access;
using FamilyMemories.Domain.Access;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.Infrastructure.Persistence;

public sealed class AccessStore(FamilyMemoriesDbContext context) : IAccessStore
{
    public Task<Member?> FindMemberByLinkAsync(byte[] linkHash, CancellationToken cancellationToken)
    {
        return context.Members.SingleOrDefaultAsync(member => member.LinkHash == linkHash, cancellationToken);
    }

    public Task<Member?> FindAdminAsync(CancellationToken cancellationToken)
    {
        return context.Members.SingleOrDefaultAsync(member => member.Role == MemberRole.Admin, cancellationToken);
    }

    public Task<Member?> FindPersonAsync(Guid id, CancellationToken cancellationToken)
    {
        return context.Members.SingleOrDefaultAsync(
            member => member.Id == id && member.Role == MemberRole.Member, cancellationToken);
    }

    public async Task<IReadOnlyList<Member>> ListPeopleAsync(CancellationToken cancellationToken)
    {
        return await context.Members.AsNoTracking()
            .Where(member => member.Role == MemberRole.Member)
            .OrderBy(member => member.CreatedAt)
            .ThenBy(member => member.Id)
            .ToListAsync(cancellationToken);
    }

    public async Task<(Session Session, Member Member)?> FindSessionAsync(
        byte[] tokenHash, CancellationToken cancellationToken)
    {
        var found = await context.Sessions.AsNoTracking()
            .Where(session => session.TokenHash == tokenHash)
            .Join(
                context.Members.AsNoTracking(),
                session => session.MemberId,
                member => member.Id,
                (session, member) => new { Session = session, Member = member })
            .SingleOrDefaultAsync(cancellationToken);
        return found is null ? null : (found.Session, found.Member);
    }

    public void Add(Member member)
    {
        context.Members.Add(member);
    }

    public void Add(Session session)
    {
        context.Sessions.Add(session);
    }

    public async Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        try
        {
            await context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new MemberChangedException();
        }
    }

    public async Task SaveChangesAndEndSessionsAsync(Member member, CancellationToken cancellationToken)
    {
        await using var transaction = await context.Database.BeginTransactionAsync(cancellationToken);

        // In this order: a device that is signing in either fails on the changed member, or is deleted here
        await SaveChangesAsync(cancellationToken);
        await context.Sessions.Where(session => session.MemberId == member.Id)
            .ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    public async Task RecordUseAsync(Session session, DateTimeOffset now, CancellationToken cancellationToken)
    {
        await context.Sessions.Where(row => row.Id == session.Id)
            .ExecuteUpdateAsync(row => row.SetProperty(item => item.LastUsedAt, now), cancellationToken);
        await context.Members.Where(row => row.Id == session.MemberId)
            .ExecuteUpdateAsync(
                row => row.SetProperty(item => item.LastUsedAt, (DateTimeOffset?)now), cancellationToken);
    }

    public Task DeleteSessionAsync(byte[] tokenHash, CancellationToken cancellationToken)
    {
        return context.Sessions.Where(session => session.TokenHash == tokenHash)
            .ExecuteDeleteAsync(cancellationToken);
    }

    public Task DeleteExpiredSessionsAsync(DateTimeOffset now, CancellationToken cancellationToken)
    {
        // The longer lifetime is enough for cleaning up: whether a session still counts is checked on every request
        var oldestUse = now - Session.MemberLifetime;
        return context.Sessions.Where(session => session.LastUsedAt <= oldestUse)
            .ExecuteDeleteAsync(cancellationToken);
    }
}
