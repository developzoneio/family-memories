namespace FamilyMemories.Api.Posts;

/// <param name="Months">The months that have photos, like <c>2025-02</c>, newest first.</param>
public sealed record TimelineMonthsResponse(IEnumerable<string> Months);
