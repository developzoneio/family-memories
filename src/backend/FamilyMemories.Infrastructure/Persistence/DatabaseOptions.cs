namespace FamilyMemories.Infrastructure.Persistence;

/// <summary>
/// Typed settings for the application database (Backend Design CFG-01, CFG-02).
/// </summary>
public sealed class DatabaseOptions
{
    /// <summary>
    /// The connection string name under <c>ConnectionStrings</c>.
    /// </summary>
    public const string CONNECTION_STRING_NAME = "Database";

    /// <summary>
    /// The full configuration key, as named in error messages. As an environment variable it is
    /// <c>ConnectionStrings__Database</c>.
    /// </summary>
    public const string CONNECTION_STRING_KEY = "ConnectionStrings:" + CONNECTION_STRING_NAME;

    public string? ConnectionString { get; set; }
}
