using FamilyMemories.Domain.Posts;

namespace FamilyMemories.UnitTests.Posts;

/// <summary>
/// The names of the five reactions (SPEC-007 FR-714; plan §3).
/// </summary>
public sealed class ReactionKindTests
{
    [Theory]
    [InlineData(ReactionKind.Heart, "heart")]
    [InlineData(ReactionKind.Like, "like")]
    [InlineData(ReactionKind.Laugh, "laugh")]
    [InlineData(ReactionKind.Wow, "wow")]
    [InlineData(ReactionKind.Sad, "sad")]
    public void Name_OfEachKind_LeadsBackToIt(ReactionKind kind, string name)
    {
        Assert.Equal(name, kind.ToName());
        Assert.Equal(kind, name.ToReactionKind());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("angry")]
    [InlineData("Heart")]
    [InlineData(" heart")]
    [InlineData("0")]
    [InlineData("heart,like")]
    [InlineData("❤️")]
    public void ToReactionKind_AnythingElse_IsRefused(string? name)
    {
        Assert.Throws<ReactionUnknownException>(() => name.ToReactionKind());
    }
}
