using FamilyMemories.Domain.Access;
using FamilyMemories.Domain.Posts;

namespace FamilyMemories.UnitTests.Posts;

/// <summary>
/// The rules for the caption, the date and the photos of a post (SPEC-007 FR-701, FR-710; plan §4).
/// </summary>
public sealed class PostTests
{
    private const string PARTY = "🎉";

    private static readonly Guid _authorId = Guid.NewGuid();
    private static readonly DateTimeOffset _now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    // 23:59 in Vietnam, and one minute later
    private static readonly DateTimeOffset _beforeMidnight = new(2030, 1, 1, 16, 59, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset _midnight = new(2030, 1, 1, 17, 0, 0, TimeSpan.Zero);

    [Theory]
    [InlineData(null, null)]
    [InlineData("", null)]
    [InlineData(" \r\n\t ", null)]
    [InlineData("\0", null)]
    [InlineData("  Tết ở Đà Lạt 🎉 \n", "Tết ở Đà Lạt 🎉")]
    [InlineData("one\r\ntwo\rthree\n\nfour", "one\ntwo\nthree\n\nfour")]
    [InlineData("\0 a\0b \0", "ab")]
    [InlineData("<b>not bold</b>", "<b>not bold</b>")]
    public void Create_Caption_IsCleanedButOtherwiseKeptAsTyped(string? typed, string? kept)
    {
        Assert.Equal(kept, Create(caption: typed).Caption);
    }

    [Fact]
    public void Create_CaptionAtTheLimit_IsKept()
    {
        var letters = new string('ế', 2_000);
        var emoji = string.Concat(Enumerable.Repeat(PARTY, 1_000));

        Assert.Equal(letters, Create(caption: $"  {letters}\r\n").Caption);
        Assert.Equal(emoji, Create(caption: emoji).Caption);
    }

    [Fact]
    public void Create_CaptionOverTheLimit_IsRefused()
    {
        var emoji = string.Concat(Enumerable.Repeat(PARTY, 1_000));

        Assert.Throws<CaptionTooLongException>(() => Create(caption: new string('ế', 2_001)));
        Assert.Throws<CaptionTooLongException>(() => Create(caption: $"{emoji}a"));
    }

    [Fact]
    public void Create_WithoutADate_HasTheDayInVietnam()
    {
        Assert.Equal(new DateOnly(2030, 1, 1), Create(now: _beforeMidnight).Date);
        Assert.Equal(new DateOnly(2030, 1, 2), Create(now: _midnight).Date);
    }

    [Fact]
    public void Create_WithADate_AcceptsEveryDayThatHasBegunInVietnam()
    {
        var second = new DateOnly(2030, 1, 2);
        var longAgo = new DateOnly(1975, 4, 30);

        Assert.Equal(longAgo, Create(date: longAgo).Date);
        Assert.Equal(second, Create(date: second, now: _midnight).Date);
        Assert.Throws<DateInFutureException>(() => Create(date: second, now: _beforeMidnight));
        Assert.Throws<DateInFutureException>(() => Create(date: second.AddDays(1), now: _midnight));
    }

    [Theory]
    [InlineData(1)]
    [InlineData(20)]
    public void LinkPhotos_KeepsTheOrder(int count)
    {
        var post = Create();
        var photoIds = CreateIds(count);

        var links = post.LinkPhotos(photoIds);

        Assert.Equal(photoIds, links.Select(link => link.PhotoId));
        Assert.Equal(Enumerable.Range(0, count), links.Select(link => link.Position));
        Assert.All(links, link => Assert.Equal(post.Id, link.PostId));
    }

    [Fact]
    public void LinkPhotos_NoneTooManyOrOneTwice_IsRefused()
    {
        var post = Create();
        var photoIds = CreateIds(2);

        Assert.Throws<PostPhotosInvalidException>(() => post.LinkPhotos([]));
        Assert.Throws<PostPhotosInvalidException>(() => post.LinkPhotos(CreateIds(21)));
        Assert.Throws<PostPhotosInvalidException>(() => post.LinkPhotos([photoIds[0], photoIds[1], photoIds[0]]));
    }

    [Fact]
    public void CanBeChangedBy_OnlyTheAuthor_IsTrue()
    {
        var post = Create();

        Assert.True(post.CanBeChangedBy(_authorId));
        Assert.False(post.CanBeChangedBy(Guid.NewGuid()));
    }

    [Theory]
    [InlineData(true, MemberRole.Member, true)]
    [InlineData(false, MemberRole.Member, false)]
    [InlineData(false, MemberRole.Admin, true)]
    public void CanBeDeletedBy_TheAuthorAndTheAdmin_IsTrue(bool isAuthor, MemberRole role, bool canDelete)
    {
        var post = Create();

        Assert.Equal(canDelete, post.CanBeDeletedBy(isAuthor == true ? _authorId : Guid.NewGuid(), role));
    }

    private static Post Create(DateOnly? date = null, string? caption = null, DateTimeOffset? now = null)
    {
        return Post.Create(_authorId, Guid.NewGuid(), date, caption, now ?? _now);
    }

    private static List<Guid> CreateIds(int count)
    {
        return Enumerable.Range(0, count).Select(_ => Guid.NewGuid()).ToList();
    }
}
