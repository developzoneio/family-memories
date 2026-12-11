namespace FamilyMemories.Api.Access;

/// <summary>
/// The person at the keyboard of a command.
/// </summary>
public interface ITerminal
{
    /// <summary>
    /// Whether the input is a keyboard. Otherwise nothing can be hidden while it is typed.
    /// </summary>
    bool IsKeyboard { get; }

    string Ask(string question);

    /// <summary>
    /// Asks without showing what is typed.
    /// </summary>
    string AskHidden(string question);

    void Say(string message);
}
