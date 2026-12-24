using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// Uploads photos and makes them ready without the worker. The renditions are invented files.
/// </summary>
public sealed class ReadyPhotos(ApiFactory factory, Uploads uploads, MigratedDatabase database)
{
    public byte[] Small { get; } = [1, 2, 3];

    public byte[] Medium { get; } = [8, 9];

    public byte[] Large { get; } = [4, 5, 6, 7];

    /// <remarks>The renditions are in the folder of January 2030, where the clock of the tests starts.</remarks>
    public async Task<Guid> StoreAsync(Device device)
    {
        var id = await uploads.StoreAsync(device, TestPhotos.Instance.CreateJpeg());
        var folder = Path.Combine(factory.PhotoFolder, "renditions", "2030", "01");
        Directory.CreateDirectory(folder);
        await File.WriteAllBytesAsync(
            Path.Combine(folder, $"{id}-s.webp"), Small, TestContext.Current.CancellationToken);
        await File.WriteAllBytesAsync(
            Path.Combine(folder, $"{id}-m.webp"), Medium, TestContext.Current.CancellationToken);
        await File.WriteAllBytesAsync(
            Path.Combine(folder, $"{id}-l.webp"), Large, TestContext.Current.CancellationToken);
        await using var context = database.CreateContext();
        await context.Database.ExecuteSqlAsync(
            $"UPDATE photos SET state = 'Ready', next_attempt_at = NULL WHERE id = {id}",
            TestContext.Current.CancellationToken);
        return id;
    }
}
