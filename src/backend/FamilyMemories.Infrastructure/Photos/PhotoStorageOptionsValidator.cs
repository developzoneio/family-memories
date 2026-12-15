using FamilyMemories.Domain.Photos;
using Microsoft.Extensions.Options;

namespace FamilyMemories.Infrastructure.Photos;

/// <summary>
/// Checks that the photo folder is set, exists and can be written (SPEC-005 plan §4; CFG-02).
/// </summary>
/// <remarks>
/// Runs when the API starts, so the commands and the migration program work without a photo folder. A missing folder is
/// never created: in production it would hide that the real one is not mounted, and the photos would be lost.
/// </remarks>
public sealed class PhotoStorageOptionsValidator : IValidateOptions<PhotoStorageOptions>
{
    private const string SETUP_HINT =
        "Set it with 'dotnet user-secrets' or the environment variable Photos__Folder "
        + "(see README, Local development > Setup).";

    private static readonly PhotoPaths _paths = new();

    public ValidateOptionsResult Validate(string? name, PhotoStorageOptions options)
    {
        if (string.IsNullOrWhiteSpace(options.Folder) == true)
        {
            return Fail($"is missing. {SETUP_HINT}");
        }

        // A relative path would depend on where the API is started
        if (Path.IsPathFullyQualified(options.Folder) == false)
        {
            return Fail($"is not a full path: {options.Folder}. {SETUP_HINT}");
        }

        if (Directory.Exists(options.Folder) == false)
        {
            return Fail($"names a folder that does not exist: {options.Folder}. Create it, or correct the setting.");
        }

        try
        {
            WriteAndDeleteFile(options.Folder);
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            return Fail($"names a folder that cannot be written: {options.Folder}. {exception.Message}");
        }

        return ValidateOptionsResult.Success;
    }

    private void WriteAndDeleteFile(string folder)
    {
        Directory.CreateDirectory(Path.Combine(folder, PhotoPaths.INCOMING_FOLDER));

        // Named like an upload, so that one left by a crash is deleted with the other leftovers
        var path = Path.Combine(folder, _paths.GetIncoming(Guid.CreateVersion7()));
        File.WriteAllText(path, "Checks that the photo folder can be written");
        File.Delete(path);
    }

    private ValidateOptionsResult Fail(string problem)
    {
        return ValidateOptionsResult.Fail($"The configuration value '{PhotoStorageOptions.FOLDER_KEY}' {problem}");
    }
}
