using System.Text.Json.Serialization;

namespace FamilyMemories.Api.Posts;

/// <summary>
/// The new caption and date of a post. Both replace what the post has (SPEC-007 FR-707).
/// </summary>
/// <param name="Caption">Missing or empty for no caption.</param>
public sealed record ChangePostRequest([property: JsonRequired] DateOnly Date, string? Caption);
