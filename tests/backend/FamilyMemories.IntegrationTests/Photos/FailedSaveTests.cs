using System.Net;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// The database fails after the photo arrived. Whether it saved the row cannot always be known, so the photo is kept
/// (SPEC-005 plan §5).
/// </summary>
public sealed class FailedSaveTests(MigratedDatabase database) : IClassFixture<MigratedDatabase>
{
    [Fact]
    public async Task Upload_WhoseRowCannotBeSaved_KeepsTheOriginalAndLogsItsIdOnly()
    {
        using var factory = new ApiFactory(database.ConnectionString);
        var uploads = new Uploads(factory, new People(database, TimeProvider.System));
        var (_, device) = await uploads.EnterAsync();
        using var _ = device;
        await using (var context = database.CreateContext())
        {
            await context.Database.ExecuteSqlRawAsync(
                "ALTER TABLE photos RENAME TO photos_away", TestContext.Current.CancellationToken);
        }

        using var response = await uploads.SendAsync(device, TestPhotos.Instance.CreateJpeg());

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Empty(uploads.FindFiles("incoming"));
        var id = Path.GetFileNameWithoutExtension(Assert.Single(uploads.FindFiles("originals")));
        Assert.Contains(
            factory.Logs.Entries, entry => entry.Message.Contains($"PhotoId={id}", StringComparison.Ordinal));
        Assert.DoesNotContain(
            factory.Logs.Entries,
            entry => $"{entry.Message} {entry.Exception}".Contains("Grandmother", StringComparison.Ordinal));
    }
}
