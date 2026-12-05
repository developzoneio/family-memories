namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// The PostgreSQL image used by every database test.
/// </summary>
public sealed class DatabaseImage
{
    // Must stay identical to the image tag in infra/compose.dev.yml (plan §2, Version policy; Technical Design QA-06)
    public const string TAG = "postgres:18.7";
}
