using FamilyMemories.Domain.Access;
using FamilyMemories.Domain.Photos;
using FamilyMemories.Domain.Posts;
using FamilyMemories.Infrastructure.Persistence;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace FamilyMemories.IntegrationTests.Database;

/// <summary>
/// The database itself keeps the rules of posts, comments and reactions (SPEC-007 FR-702, FR-708, FR-714, FR-717;
/// plan §3).
/// </summary>
public sealed class PostTablesTests(MigratedDatabase database, SharedDatabaseFixture shared)
    : IClassFixture<MigratedDatabase>
{
    private const string CAPTION = "Invented caption: Tết ở Đà Lạt 🎉";

    private static readonly DateTimeOffset _now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly _date = new(2029, 2, 13);

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Save_PostWithEverything_IsReadBack()
    {
        var content = await SaveAsync(database.CreateContext());

        await using var context = database.CreateContext();
        Assert.Equivalent(
            content.Post,
            await context.Posts.SingleAsync(post => post.Id == content.Post.Id, Cancellation),
            strict: true);
        Assert.Equivalent(
            content.Links,
            await context.PostPhotos.Where(link => link.PostId == content.Post.Id)
                .OrderBy(link => link.Position).ToListAsync(Cancellation),
            strict: true);
        Assert.Equivalent(
            content.Comment,
            await context.Comments.SingleAsync(comment => comment.PostId == content.Post.Id, Cancellation),
            strict: true);
        Assert.Equivalent(
            content.Reaction,
            await context.Reactions.SingleAsync(reaction => reaction.PostId == content.Post.Id, Cancellation),
            strict: true);
        Assert.Equal((CAPTION, _date), (content.Post.Caption, content.Post.Date));
    }

    [Theory]
    [InlineData(ReactionKind.Heart, "heart")]
    [InlineData(ReactionKind.Like, "like")]
    [InlineData(ReactionKind.Laugh, "laugh")]
    [InlineData(ReactionKind.Wow, "wow")]
    [InlineData(ReactionKind.Sad, "sad")]
    public async Task Save_Reaction_IsStoredByItsName(ReactionKind kind, string name)
    {
        var content = await SaveAsync(database.CreateContext());
        await using var context = database.CreateContext();
        await context.Reactions.Where(reaction => reaction.PostId == content.Post.Id)
            .ExecuteUpdateAsync(row => row.SetProperty(reaction => reaction.Kind, kind), Cancellation);

        var stored = await context.Database
            .SqlQuery<string>($"SELECT kind AS \"Value\" FROM reactions WHERE post_id = {content.Post.Id}")
            .SingleAsync(Cancellation);

        Assert.Equal(name, stored);
    }

    [Fact]
    public async Task Save_PhotoInASecondPost_IsRefused()
    {
        var content = await SaveAsync(database.CreateContext());
        await using var context = database.CreateContext();
        var other = CreatePost(content.Post.AuthorId);
        context.Posts.Add(other);
        context.PostPhotos.Add(new PostPhoto(content.Links[0].PhotoId, other.Id, position: 0));

        await AssertRefusedAsync(context, "PK_post_photos");
    }

    [Fact]
    public async Task Save_TwoPhotosAtOnePlace_IsRefused()
    {
        var content = await SaveAsync(database.CreateContext());
        await using var context = database.CreateContext();
        var photo = CreatePhoto(content.Post.AuthorId);
        context.Photos.Add(photo);
        context.PostPhotos.Add(new PostPhoto(photo.Id, content.Post.Id, content.Links[0].Position));

        await AssertRefusedAsync(context, "ux_post_photos_post_id_position");
    }

    [Fact]
    public async Task Save_SameRequestTwice_IsRefusedForOnePersonOnly()
    {
        var content = await SaveAsync(database.CreateContext());
        await using (var context = database.CreateContext())
        {
            context.Posts.Add(CreatePost(content.Post.AuthorId, content.Post.RequestId));
            await AssertRefusedAsync(context, "ux_posts_author_id_request_id");
        }

        await using (var context = database.CreateContext())
        {
            context.Comments.Add(CreateComment(
                content.Post.Id, content.Comment.AuthorId, content.Comment.RequestId));
            await AssertRefusedAsync(context, "ux_comments_author_id_request_id");
        }

        await using (var context = database.CreateContext())
        {
            context.Posts.Add(CreatePost(content.Comment.AuthorId, content.Post.RequestId));
            context.Comments.Add(CreateComment(content.Post.Id, content.Post.AuthorId, content.Comment.RequestId));
            Assert.Equal(2, await context.SaveChangesAsync(Cancellation));
        }
    }

    [Fact]
    public async Task Save_SecondReactionOfOnePerson_IsRefused()
    {
        var content = await SaveAsync(database.CreateContext());
        await using var context = database.CreateContext();
        context.Reactions.Add(new Reaction(
            content.Post.Id, content.Reaction.MemberId, ReactionKind.Sad, _now));

        await AssertRefusedAsync(context, "PK_reactions");
    }

    [Fact]
    public async Task DeletePost_TakesCommentsAndReactionsButKeepsItsPhotos()
    {
        var content = await SaveAsync(database.CreateContext());
        var photoIds = content.Links.Select(link => link.PhotoId).ToArray();
        await using var context = database.CreateContext();

        Assert.Equal(1, await context.Posts.Where(post => post.Id == content.Post.Id).ExecuteDeleteAsync(Cancellation));

        Assert.False(await context.PostPhotos.AnyAsync(link => link.PostId == content.Post.Id, Cancellation));
        Assert.False(await context.Comments.AnyAsync(comment => comment.PostId == content.Post.Id, Cancellation));
        Assert.False(await context.Reactions.AnyAsync(reaction => reaction.PostId == content.Post.Id, Cancellation));
        Assert.Equal(2, await context.Photos.CountAsync(photo => photoIds.Contains(photo.Id), Cancellation));
    }

    [Fact]
    public async Task DeletePhoto_TakesItsLinkOnly()
    {
        var content = await SaveAsync(database.CreateContext());
        await using var context = database.CreateContext();

        Assert.Equal(1, await context.Photos.Where(photo => photo.Id == content.Links[0].PhotoId)
            .ExecuteDeleteAsync(Cancellation));

        var left = await context.PostPhotos.SingleAsync(link => link.PostId == content.Post.Id, Cancellation);
        Assert.Equal(content.Links[1].PhotoId, left.PhotoId);
        Assert.True(await context.Posts.AnyAsync(post => post.Id == content.Post.Id, Cancellation));
    }

    [Theory]
    [InlineData("post", "FK_posts_members_author_id")]
    [InlineData("comment", "FK_comments_members_author_id")]
    [InlineData("reaction", "FK_reactions_members_member_id")]
    public async Task DeleteMember_WhoLeftSomething_IsRefused(string what, string constraint)
    {
        await using var context = database.CreateContext();
        var author = AddMember(context);
        var person = AddMember(context);
        var post = CreatePost(what == "post" ? person.Id : author.Id);
        context.Posts.Add(post);
        if (what == "comment")
        {
            context.Comments.Add(CreateComment(post.Id, person.Id));
        }
        else if (what == "reaction")
        {
            context.Reactions.Add(new Reaction(post.Id, person.Id, ReactionKind.Like, _now));
        }

        await context.SaveChangesAsync(Cancellation);

        var error = await Assert.ThrowsAsync<PostgresException>(() => context.Members
            .Where(member => member.Id == person.Id)
            .ExecuteDeleteAsync(Cancellation));

        Assert.Equal(constraint, error.ConstraintName);
    }

    [Theory]
    [InlineData("ix_posts_created_at_id", "(created_at, id)")]
    [InlineData("ix_posts_post_date_id", "(post_date, id)")]
    [InlineData("ix_comments_post_id_created_at_id", "(post_id, created_at, id)")]
    public async Task Index_ForTheLists_Exists(string name, string columns)
    {
        await using var context = database.CreateContext();

        var definition = await context.Database
            .SqlQuery<string>($"SELECT indexdef AS \"Value\" FROM pg_indexes WHERE indexname = {name}")
            .SingleOrDefaultAsync(Cancellation);

        Assert.EndsWith(columns, definition, StringComparison.Ordinal);
    }

    [Fact]
    public async Task ApplicationRole_UsesTheTablesButCannotChangeThem()
    {
        var production = await ProductionRoleDatabase.CreateAsync(shared, Cancellation);
        var content = await SaveAsync(production.CreateContext());
        await using var context = production.CreateContext();

        Assert.Equal(2, await context.PostPhotos.CountAsync(Cancellation));
        Assert.Equal(1, await context.Reactions.ExecuteUpdateAsync(
            row => row.SetProperty(reaction => reaction.Kind, ReactionKind.Wow), Cancellation));
        Assert.Equal(1, await context.Comments.ExecuteDeleteAsync(Cancellation));
        Assert.Equal(1, await context.Posts.Where(post => post.Id == content.Post.Id).ExecuteDeleteAsync(Cancellation));

        foreach (var sql in new[]
        {
            "ALTER TABLE posts ADD COLUMN extra text",
            "ALTER TABLE post_photos ADD COLUMN extra text",
            "ALTER TABLE comments ADD COLUMN extra text",
            "ALTER TABLE reactions ADD COLUMN extra text",
        })
        {
            var error = await Assert.ThrowsAsync<PostgresException>(() =>
                context.Database.ExecuteSqlRawAsync(sql, Cancellation));
            Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, error.SqlState);
        }
    }

    /// <summary>
    /// Saves a post with two photos, and a comment and a reaction of someone else, and closes the context.
    /// </summary>
    private static async Task<SavedPost> SaveAsync(FamilyMemoriesDbContext newContext)
    {
        await using var context = newContext;
        var author = AddMember(context);
        var other = AddMember(context);
        var photos = new[] { CreatePhoto(author.Id), CreatePhoto(author.Id) };
        var post = CreatePost(author.Id);
        var links = photos.Select((photo, position) => new PostPhoto(photo.Id, post.Id, position)).ToArray();
        var comment = CreateComment(post.Id, other.Id);
        var reaction = new Reaction(post.Id, other.Id, ReactionKind.Heart, _now);
        context.Photos.AddRange(photos);
        context.Posts.Add(post);
        context.PostPhotos.AddRange(links);
        context.Comments.Add(comment);
        context.Reactions.Add(reaction);
        await context.SaveChangesAsync(Cancellation);
        return new SavedPost(post, links, comment, reaction);
    }

    private static async Task AssertRefusedAsync(FamilyMemoriesDbContext context, string constraint)
    {
        var error = await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync(Cancellation));
        Assert.Equal(constraint, Assert.IsType<PostgresException>(error.InnerException).ConstraintName);
    }

    private static Member AddMember(FamilyMemoriesDbContext context)
    {
        var member = Member.CreatePerson("Tester", Guid.NewGuid().ToByteArray(), _now);
        context.Members.Add(member);
        return member;
    }

    private static Photo CreatePhoto(Guid uploaderId)
    {
        return Photo.Store(Guid.CreateVersion7(_now), uploaderId, PhotoFormat.Jpeg, bytes: 1, new byte[32], _now);
    }

    private static Post CreatePost(Guid authorId, Guid? requestId = null)
    {
        return Post.Create(authorId, requestId ?? Guid.NewGuid(), _date, CAPTION, _now);
    }

    private static Comment CreateComment(Guid postId, Guid authorId, Guid? requestId = null)
    {
        return Comment.Create(postId, authorId, requestId ?? Guid.NewGuid(), "Invented comment", _now);
    }

    private sealed record SavedPost(Post Post, PostPhoto[] Links, Comment Comment, Reaction Reaction);
}
