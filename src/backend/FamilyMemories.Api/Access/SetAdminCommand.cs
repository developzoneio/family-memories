using FamilyMemories.Application.Access;
using FamilyMemories.Domain.Access;
using FamilyMemories.Domain.Errors;

namespace FamilyMemories.Api.Access;

/// <summary>
/// Creates or replaces the Admin, from the server only (SPEC-004 FR-401; plan §5).
/// </summary>
public sealed class SetAdminCommand(AdminService admins, ITerminal terminal)
{
    public const string NAME = "set-admin";

    private const int SUCCESS = 0;
    private const int FAILURE = 1;

    /// <returns>The exit code of the program.</returns>
    public async Task<int> RunAsync(CancellationToken cancellationToken)
    {
        if (terminal.IsKeyboard == false)
        {
            return Refuse("This command needs a terminal to type in. With Docker, use 'docker exec -it'.");
        }

        var username = terminal.Ask("Admin username: ");
        var password = terminal.AskHidden(
            $"Password, at least {Member.MIN_PASSWORD_LENGTH} characters (hidden while typing): ");
        if (terminal.AskHidden("The same password again: ") != password)
        {
            return Refuse("The two passwords are different.");
        }

        try
        {
            await admins.SetAsync(username, password, cancellationToken);
        }
        catch (ValidationException exception)
        {
            return Refuse(exception.Message);
        }

        terminal.Say("The Admin is saved. Every device that was signed in as the Admin is now signed out.");
        return SUCCESS;
    }

    private int Refuse(string reason)
    {
        terminal.Say($"{reason} Nothing was changed.");
        return FAILURE;
    }
}
