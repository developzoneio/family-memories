using FamilyMemories.Domain.Access;

namespace FamilyMemories.Application.Access;

/// <summary>
/// The one Admin, who has a username and a password (SPEC-004 US-404).
/// </summary>
public sealed class AdminService(
    IAccessStore store, IPasswordHasher passwords, SessionService sessions, TimeProvider clock)
{
    /// <summary>
    /// Creates the Admin, or replaces the username and password and signs the Admin out everywhere.
    /// </summary>
    /// <exception cref="InvalidNameException">The username is empty or too long.</exception>
    /// <exception cref="PasswordTooShortException">The password has too few characters.</exception>
    public async Task SetAsync(string username, string password, CancellationToken cancellationToken)
    {
        if (password.Length < Member.MIN_PASSWORD_LENGTH)
        {
            throw new PasswordTooShortException();
        }

        var now = clock.GetUtcNow();
        var passwordHash = passwords.Hash(password);
        var admin = await store.FindAdminAsync(cancellationToken);
        if (admin is null)
        {
            admin = Member.CreateAdmin(username, passwordHash, now);
            store.Add(admin);
        }
        else
        {
            admin.ReplaceCredentials(username, passwordHash, now);
        }

        await store.SaveChangesAndEndSessionsAsync(admin, cancellationToken);
    }

    /// <returns>Who signed in, and the value for the device's cookie.</returns>
    /// <exception cref="SignInRefusedException">The username or the password is wrong.</exception>
    public async Task<(CurrentMember Member, string Token)> SignInAsync(
        string? username, string? password, string? previousToken, CancellationToken cancellationToken)
    {
        var admin = await store.FindAdminAsync(cancellationToken);

        // Before looking at the username, so that every refusal takes as long (FR-415)
        var isPasswordRight = IsPasswordRight(admin, password ?? string.Empty);
        if (admin is null || username?.Trim() != admin.Username || isPasswordRight == false)
        {
            throw new SignInRefusedException();
        }

        var token = await sessions.StartAsync(admin, previousToken, cancellationToken);
        return (new CurrentMember(admin.Id, admin.Name, admin.Role), token);
    }

    private bool IsPasswordRight(Member? admin, string password)
    {
        if (admin?.PasswordHash is null)
        {
            // Takes as long as checking
            passwords.Hash(password);
            return false;
        }

        return passwords.IsMatch(admin.PasswordHash, password);
    }
}
