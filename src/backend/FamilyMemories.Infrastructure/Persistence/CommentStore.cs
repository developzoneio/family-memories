using FamilyMemories.Application.Posts;
using FamilyMemories.Domain.Posts;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.Infrastructure.Persistence;

public sealed class CommentStore(FamilyMemoriesDbContext context) : ICommentStore
{
    public async Task<Comment?> AddAsync(Comment comment, CancellationToken cancellationToken)
    {
        await using var transaction = await context.Database.BeginTransactionAsync(cancellationToken);
        if (await context.LockPostForAsync(comment.PostId, comment.AuthorId, cancellationToken) == false)
        {
            return null;
        }

        var existing = await context.Comments.AsNoTracking().SingleOrDefaultAsync(
            row => row.AuthorId == comment.AuthorId && row.RequestId == comment.RequestId, cancellationToken);
        if (existing is not null)
        {
            return existing;
        }

        context.Comments.Add(comment);
        await context.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return comment;
    }

    public Task<CommentView?> FindAsync(Guid id, CancellationToken cancellationToken)
    {
        return Read(context.Comments.Where(comment => comment.Id == id)).SingleOrDefaultAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<CommentView>?> ListAsync(Guid postId, CancellationToken cancellationToken)
    {
        if (await context.HasPhotosAsync(postId, cancellationToken) == false)
        {
            return null;
        }

        return await Read(context.Comments
                .Where(comment => comment.PostId == postId)
                .OrderBy(comment => comment.CreatedAt)
                .ThenBy(comment => comment.Id))
            .ToListAsync(cancellationToken);
    }

    public async Task<bool> DeleteAsync(Guid id, CancellationToken cancellationToken)
    {
        return await context.Comments.Where(comment => comment.Id == id).ExecuteDeleteAsync(cancellationToken) > 0;
    }

    private IQueryable<CommentView> Read(IQueryable<Comment> comments)
    {
        return comments.AsNoTracking().Join(
            context.Members.AsNoTracking(),
            comment => comment.AuthorId,
            member => member.Id,
            (comment, member) => new CommentView(comment, member.Name));
    }
}
