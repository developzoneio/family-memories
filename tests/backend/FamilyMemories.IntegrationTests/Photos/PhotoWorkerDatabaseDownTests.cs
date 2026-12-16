using System.Net;
using System.Security.Cryptography;
using FamilyMemories.Api.Health;
using FamilyMemories.Domain.Access;
using FamilyMemories.Domain.Photos;
using FamilyMemories.Infrastructure.Persistence;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// The photo worker outlives an interruption of the database (SPEC-005 NFR-503; plan §6).
/// </summary>
/// <remarks>
/// Uses a dedicated container because the test stops and starts it.
/// </remarks>
public sealed class PhotoWorkerDatabaseDownTests(DedicatedDatabaseFixture database)
    : IClassFixture<DedicatedDatabaseFixture>
{
    private static readonly TimeSpan _outage = TimeSpan.FromSeconds(12);

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Worker_WhenTheDatabaseStopsForLongerThanItsPolling_ContinuesAfterwards()
    {
        await using (var context = CreateContext())
        {
            await context.Database.MigrateAsync(Cancellation);
        }

        using var factory = new ApiFactory(database.ConnectionString) { RunPhotoWorker = true };
        using var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, await GetStatusAsync(client, HealthEndpointExtensions.READY_PATH));

        await database.Container.StopAsync(Cancellation);
        var end = DateTime.UtcNow + _outage;
        while (DateTime.UtcNow < end)
        {
            Assert.Equal(HttpStatusCode.OK, await GetStatusAsync(client, HealthEndpointExtensions.LIVE_PATH));
            await Task.Delay(TimeSpan.FromMilliseconds(500), Cancellation);
        }

        Assert.Contains(factory.Logs.Entries, entry =>
            entry.Message.Contains("The photo worker", StringComparison.Ordinal) && entry.Exception is null);
        await database.Container.StartAsync(Cancellation);
        for (var attempt = 0; attempt < 60; attempt++)
        {
            if (await GetStatusAsync(client, HealthEndpointExtensions.READY_PATH) == HttpStatusCode.OK)
            {
                break;
            }

            await Task.Delay(TimeSpan.FromMilliseconds(500), Cancellation);
        }

        var id = await AddPhotoAsync(factory.PhotoFolder);
        for (var attempt = 0; attempt < 60; attempt++)
        {
            await using var context = CreateContext();
            var photo = await context.Photos.SingleAsync(row => row.Id == id, Cancellation);
            if (photo.State == PhotoState.Ready)
            {
                return;
            }

            await Task.Delay(TimeSpan.FromMilliseconds(500), Cancellation);
        }

        Assert.Fail("The worker should make renditions again after the database returns.");
    }

    private static async Task<HttpStatusCode> GetStatusAsync(HttpClient client, string path)
    {
        using var response = await client.GetAsync(path, Cancellation);
        return response.StatusCode;
    }

    private FamilyMemoriesDbContext CreateContext()
    {
        return new FamilyMemoriesDbContext(
            new DbContextOptionsBuilder<FamilyMemoriesDbContext>().UseNpgsql(database.ConnectionString).Options);
    }

    private async Task<Guid> AddPhotoAsync(string folder)
    {
        var now = DateTimeOffset.UtcNow;
        var content = TestPhotos.Instance.CreateJpeg();
        var person = Member.CreatePerson("Tester", new SecretGenerator().CreateLinkCode().Hash, now);
        var photo = Photo.Store(
            Guid.CreateVersion7(now), person.Id, PhotoFormat.Jpeg, content.Length, SHA256.HashData(content), now);
        var month = Directory.CreateDirectory(Path.Combine(folder, "originals", $"{now:yyyy}", $"{now:MM}"));
        await File.WriteAllBytesAsync(Path.Combine(month.FullName, $"{photo.Id}.jpg"), content, Cancellation);
        await using var context = CreateContext();
        context.Members.Add(person);
        context.Photos.Add(photo);
        await context.SaveChangesAsync(Cancellation);
        return photo.Id;
    }
}
