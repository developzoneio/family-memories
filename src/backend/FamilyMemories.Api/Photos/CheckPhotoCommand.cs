using FamilyMemories.Api.Access;
using FamilyMemories.Application.Photos;
using FamilyMemories.Domain.Photos;

namespace FamilyMemories.Api.Photos;

/// <summary>
/// Proves that the released program can read a HEIC photo (SPEC-005 plan DEC-511). It needs no database and no setting.
/// </summary>
public sealed class CheckPhotoCommand(IPhotoRenderer renderer, ITerminal terminal)
{
    public const string NAME = "check-photo";

    private const int SUCCESS = 0;
    private const int FAILURE = 1;

    /// <param name="arguments">The photo and, if the result is to be looked at, the WebP file to write.</param>
    /// <returns>The exit code of the program.</returns>
    public async Task<int> RunAsync(IReadOnlyList<string> arguments, CancellationToken cancellationToken)
    {
        if (arguments.Count is not (1 or 2))
        {
            return Fail($"Use: {NAME} <HEIC photo> [<new WebP file>]");
        }

        if (File.Exists(arguments[0]) == false)
        {
            return Fail("There is no such photo.");
        }

        if (arguments.Count == 2 && File.Exists(arguments[1]) == true)
        {
            return Fail("The WebP file already exists.");
        }

        RenderedPhoto rendered;
        try
        {
            rendered = renderer.Render(arguments[0], PhotoFormat.Heic);
        }
        catch (UnreadablePhotoException exception)
        {
            return Fail($"{exception.Message} {exception.Reason}");
        }

        var large = rendered.Large;
        if (arguments.Count == 2)
        {
            await File.WriteAllBytesAsync(arguments[1], large.Content, cancellationToken);
        }

        terminal.Say(
            $"Photo, upright: {rendered.OriginalWidth} x {rendered.OriginalHeight} px. "
            + $"WebP: {large.Width} x {large.Height} px, {large.Content.Length} bytes.");
        return SUCCESS;
    }

    private int Fail(string reason)
    {
        terminal.Say(reason);
        return FAILURE;
    }
}
