namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// The test classes that start the real program. They run one after the other, when all other tests have finished.
/// </summary>
/// <remarks>
/// On Windows, a new process also gets the files that ImageMagick has open in this one at that moment, and keeps them
/// open until it ends. Another test could then not delete its photos.
/// </remarks>
[CollectionDefinition(DisableParallelization = true)]
public sealed class StartedProgramCollection
{
}
