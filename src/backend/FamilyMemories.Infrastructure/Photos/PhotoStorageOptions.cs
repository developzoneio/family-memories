namespace FamilyMemories.Infrastructure.Photos;

/// <summary>
/// Typed settings for the folder that holds the photos (SPEC-005 plan §4; Backend Design CFG-01, CFG-02).
/// </summary>
public sealed class PhotoStorageOptions
{
    /// <summary>
    /// The full configuration key, as named in error messages. As an environment variable it is
    /// <c>Photos__Folder</c>.
    /// </summary>
    public const string FOLDER_KEY = "Photos:Folder";

    public string? Folder { get; set; }
}
