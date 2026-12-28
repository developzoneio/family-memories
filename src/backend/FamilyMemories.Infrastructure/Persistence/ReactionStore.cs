using FamilyMemories.Application.Posts;
using FamilyMemories.Domain.Posts;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.Infrastructure.Persistence;

public sealed class ReactionStore(FamilyMemoriesDbContext context) : IReactionStore
{
    public async Task<bool> SetAsync(Reaction reaction, CancellationToken cancellationToken)
    {
        await using var transaction = await context.Database.BeginTransactionAsync(cancellationToken);
        if (await context.LockPostForAsync(reaction.PostId, reaction.MemberId, cancellationToken) == false)
        {
            return false;
        }

        var changed = await Find(reaction.PostId, reaction.MemberId)
            .ExecuteUpdateAsync(row => row.SetProperty(existing => existing.Kind, reaction.Kind), cancellationToken);
        if (changed == 0)
        {
            context.Reactions.Add(reaction);
            await context.SaveChangesAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return true;
    }

    public Task RemoveAsync(Guid postId, Guid memberId, CancellationToken cancellationToken)
    {
        return Find(postId, memberId).ExecuteDeleteAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<ReactionView>?> ListAsync(Guid postId, CancellationToken cancellationToken)
    {
        if (await context.HasPhotosAsync(postId, cancellationToken) == false)
        {
            return null;
        }

        var reactions = await context.Reactions.AsNoTracking()
            .Where(reaction => reaction.PostId == postId)
            .OrderBy(reaction => reaction.CreatedAt)
            .ThenBy(reaction => reaction.MemberId)
            .Join(
                context.Members.AsNoTracking(),
                reaction => reaction.MemberId,
                member => member.Id,
                (reaction, member) => new ReactionView(member.Name, reaction.Kind))
            .ToListAsync(cancellationToken);

        // Here, because the database knows the kinds by name only. The order by time stays within each kind.
        return reactions.OrderBy(reaction => reaction.Kind).ToList();
    }

    private IQueryable<Reaction> Find(Guid postId, Guid memberId)
    {
        return context.Reactions.Where(reaction => reaction.PostId == postId && reaction.MemberId == memberId);
    }
}
