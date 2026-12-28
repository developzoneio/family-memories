using FamilyMemories.Domain.Access;
using FamilyMemories.Domain.Posts;

namespace FamilyMemories.UnitTests.Posts;

/// <summary>
/// The rules for the text of a comment and for who may delete it (SPEC-007 FR-712, FR-713; plan §4).
/// </summary>
public sealed class CommentTests
{
    private const string PARTY = "🎉";

    private static readonly Guid _postId = Guid.NewGuid();
    private static readonly Guid _authorId = Guid.NewGuid();

    [Theory]
    [InlineData("  Đẹp quá 🎉 \n", "Đẹp quá 🎉")]
    [InlineData("one\r\ntwo\rthree\n\nfour", "one\ntwo\nthree\n\nfour")]
    [InlineData("\0 a\0b \0", "ab")]
    [InlineData("<b>not bold</b>", "<b>not bold</b>")]
    public void Create_Text_IsCleanedButOtherwiseKeptAsTyped(string typed, string kept)
    {
        Assert.Equal(kept, Create(typed).Text);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" \r\n\t ")]
    [InlineData(" \0 ")]
    public void Create_TextWithNothingLeft_IsRefused(string? typed)
    {
        Assert.Throws<CommentEmptyException>(() => Create(typed));
    }

    [Fact]
    public void Create_TextAtTheLimit_IsKept()
    {
        var letters = new string('ế', 1_000);
        var emoji = string.Concat(Enumerable.Repeat(PARTY, 500));

        Assert.Equal(letters, Create($"  {letters}\r\n").Text);
        Assert.Equal(emoji, Create(emoji).Text);
    }

    [Fact]
    public void Create_TextOverTheLimit_IsRefused()
    {
        var emoji = string.Concat(Enumerable.Repeat(PARTY, 500));

        Assert.Throws<CommentTooLongException>(() => Create(new string('ế', 1_001)));
        Assert.Throws<CommentTooLongException>(() => Create($"{emoji}a"));
    }

    [Theory]
    [InlineData(true, MemberRole.Member, true)]
    [InlineData(true, MemberRole.Admin, true)]
    [InlineData(false, MemberRole.Admin, true)]
    [InlineData(false, MemberRole.Member, false)]
    public void Delete_ByTheWriterAndTheAdmin_IsAllowed(bool isWriter, MemberRole role, bool canDelete)
    {
        var comment = Create("Invented comment");
        var memberId = isWriter == true ? _authorId : Guid.NewGuid();

        var exception = Record.Exception(() => comment.EnsureDeletableBy(memberId, role));

        Assert.Equal(canDelete, comment.CanBeDeletedBy(memberId, role));
        Assert.Equal(canDelete == true ? null : typeof(CommentForbiddenException), exception?.GetType());
    }

    [Fact]
    public void IsAskedForBy_SameTextUnderTheSamePost_IsTrue()
    {
        var comment = Create("Invented\ncomment");

        Assert.True(comment.IsAskedForBy(_postId, " Invented\r\ncomment "));
        Assert.False(comment.IsAskedForBy(_postId, "Another invented comment"));
        Assert.False(comment.IsAskedForBy(Guid.NewGuid(), "Invented\ncomment"));
    }

    private static Comment Create(string? text)
    {
        return Comment.Create(
            _postId, _authorId, Guid.NewGuid(), text, new DateTimeOffset(2030, 1, 1, 0, 0, 0, TimeSpan.Zero));
    }
}
