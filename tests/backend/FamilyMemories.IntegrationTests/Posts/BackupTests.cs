using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using FamilyMemories.Domain.Photos;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using FamilyMemories.IntegrationTests.Photos;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace FamilyMemories.IntegrationTests.Posts;

/// <summary>
/// A backup of the database and the originals, restored into another place (SPEC-007 FR-718, AT-718; plan §9).
/// </summary>
public sealed class BackupTests(SharedDatabaseFixture shared)
{
    private const string POSTS_PATH = "/api/posts";
    private const string CAPTION = "Tết ở quê ngoại 🎉\n<b>đẹp quá</b>\n\"một\\hai\"";
    private const int RENDITIONS = 3;

    private readonly TestClock _clock = new();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task BackupRestoredElsewhere_HasEveryPostCommentAndReactionWithItsPhotos()
    {
        using var folder = new TemporaryFolder();
        using var restoredFolder = new TemporaryFolder();
        await using var production = await ProductionRoleDatabase.CreateAsync(shared, Cancellation);
        Site site;
        using (var factory = CreateFactory(production, folder))
        {
            site = await FillAsync(factory, production.Database);
        }

        var rows = await ReadRowsAsync(production.Database);

        // Not migrated: everything in it comes from the backup
        await using var restored = production.At(new MigratedDatabase(shared));
        await BackUpAndRestoreAsync(production.Database.Name, restored.Database.Name);
        CopyOriginals(folder, restoredFolder);

        // Before an application opens it, which changes the state of the photos
        Assert.All(rows, table => Assert.True(table.Value.Count > 0, $"The test puts nothing into {table.Key}"));
        var restoredRows = await ReadRowsAsync(restored.Database);
        Assert.Equal(rows.Keys, restoredRows.Keys);
        Assert.All(rows, table => Assert.Equal(table.Value, restoredRows[table.Key]));
        await AssertOriginalsAsync(restored.Database, restoredFolder);

        using (var factory = CreateFactory(restored, restoredFolder))
        {
            await AssertWorksAsync(factory, restored.Database, site);
        }
    }

    private ApiFactory CreateFactory(ProductionRoleDatabase database, TemporaryFolder folder)
    {
        return new ApiFactory(database.ConnectionString)
        {
            PhotoFolder = folder.FolderPath,
            Clock = _clock,
            PasswordHasher = new FakePasswordHasher(),
            RunPhotoWorker = true,
        };
    }

    /// <summary>
    /// Makes posts, comments and reactions of two members, the Admin, and a member who is revoked afterwards.
    /// </summary>
    private async Task<Site> FillAsync(ApiFactory factory, MigratedDatabase database)
    {
        var people = new People(database, _clock);
        var uploads = new Uploads(factory, people);
        var account = new AdminAccount(factory);
        await account.SetAsync();
        using var admin = await account.SignInAsync();
        var (auntId, aunt) = await uploads.EnterAsync();
        using var _ = aunt;
        var (uncleId, uncle) = await uploads.EnterAsync();
        using var __ = uncle;
        var (cousinId, cousin) = await uploads.EnterAsync();
        using var ___ = cousin;
        await RenameAsync(database, auntId, "Invented Aunt");
        await RenameAsync(database, uncleId, "Invented Uncle");
        await RenameAsync(database, cousinId, "Invented Cousin");

        // Each photo has a length of its own, so that no two originals are the same
        var length = TestPhotos.Instance.CreateJpeg().Length;
        var photoIds = new List<Guid>();
        foreach (var device in new[] { aunt, aunt, aunt, admin, cousin, aunt })
        {
            photoIds.Add(await uploads.StoreAsync(device, TestPhotos.Instance.CreateJpegOfLength(++length)));
        }

        await WaitUntilReadyAsync(uploads, database, photoIds.Count);

        // Not in the order of the uploads
        var first = await MakeAsync(uploads, aunt, [photoIds[2], photoIds[0], photoIds[1]], CAPTION);
        _clock.Advance(TimeSpan.FromMinutes(1));
        var second = await MakeAsync(uploads, admin, [photoIds[3]], caption: null);
        _clock.Advance(TimeSpan.FromMinutes(1));
        var third = await MakeAsync(uploads, cousin, [photoIds[4]], "Before the change");
        _clock.Advance(TimeSpan.FromMinutes(1));
        await SendAsync(
            cousin, HttpMethod.Patch, $"{POSTS_PATH}/{third}", new { date = "1998-02-28", caption = "After it" });

        foreach (var (device, postId, text) in new[]
        {
            (uncle, first, "Nhớ bà ngoại quá 🥹"),
            (cousin, first, "two\nlines"),
            (aunt, first, "third"),
            (admin, third, "on the post of someone else"),
        })
        {
            await WriteAsync(device, postId, text);
            _clock.Advance(TimeSpan.FromMinutes(1));
        }

        foreach (var (device, postId, kind) in new[]
        {
            (uncle, first, "heart"),
            (cousin, first, "laugh"),
            (admin, first, "heart"),
            (aunt, second, "wow"),
            (uncle, third, "sad"),
        })
        {
            await ReactAsync(device, postId, kind);
            _clock.Advance(TimeSpan.FromMinutes(1));
        }

        await people.RevokeAsync(cousinId);
        Guid[] postIds = [first, second, third];
        return new Site(
            photoIds,
            photoIds[^1],
            first,
            uncle.Token!,
            admin.Token!,
            await ReadAnswersAsync(uploads, uncle, postIds),
            await ReadAnswersAsync(uploads, admin, postIds),
            postIds);
    }

    /// <summary>
    /// Uses the commands of infra/home-server/backup.ps1 and of the runbook, Section 5.
    /// </summary>
    private async Task BackUpAndRestoreAsync(string name, string restoredName)
    {
        var user = new NpgsqlConnectionStringBuilder(shared.ConnectionString).Username!;
        var file = $"/tmp/{name}.dump";
        await RunAsync("pg_dump", "--username", user, "--format", "custom", "--file", file, name);
        await RunAsync("createdb", "-U", user, restoredName);
        await RunAsync("pg_restore", "-U", user, "--exit-on-error", "-d", restoredName, file);
    }

    private async Task RunAsync(params string[] command)
    {
        var result = await shared.Container.ExecAsync(command, Cancellation);
        Assert.True(result.ExitCode == 0, $"{command[0]} failed: {result.Stderr}");
    }

    /// <summary>
    /// Leaves out the renditions, as the backup does.
    /// </summary>
    private static void CopyOriginals(TemporaryFolder from, TemporaryFolder to)
    {
        var source = Path.Combine(from.FolderPath, "originals");
        foreach (var file in Directory.GetFiles(source, "*", SearchOption.AllDirectories))
        {
            var copy = Path.Combine(to.FolderPath, "originals", Path.GetRelativePath(source, file));
            Directory.CreateDirectory(Path.GetDirectoryName(copy)!);
            File.Copy(file, copy);
        }
    }

    /// <returns>Every row of every table, read with the rights of the owner.</returns>
    private static async Task<SortedDictionary<string, List<string>>> ReadRowsAsync(MigratedDatabase database)
    {
        await using var connection = new NpgsqlConnection(database.ConnectionString);
        await connection.OpenAsync(Cancellation);

        // Asked of the database, so that a table of a later milestone is compared too
        var tables = await ReadAsync(connection, "SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
        var rows = new SortedDictionary<string, List<string>>(StringComparer.Ordinal);
        foreach (var table in tables)
        {
            rows[table] = await ReadAsync(connection, $"SELECT to_jsonb(t)::text FROM \"{table}\" t ORDER BY 1");
        }

        return rows;
    }

    private static async Task<List<string>> ReadAsync(NpgsqlConnection connection, string sql)
    {
        await using var command = new NpgsqlCommand(sql, connection);
        await using var reader = await command.ExecuteReaderAsync(Cancellation);
        var values = new List<string>();
        while (await reader.ReadAsync(Cancellation) == true)
        {
            values.Add(reader.GetString(0));
        }

        return values;
    }

    private static async Task AssertOriginalsAsync(MigratedDatabase database, TemporaryFolder folder)
    {
        await using var context = database.CreateContext();
        var expected = await context.Photos.AsNoTracking()
            .ToDictionaryAsync(photo => photo.Id, photo => Convert.ToHexString(photo.OriginalSha256), Cancellation);
        var files = Directory.GetFiles(
            Path.Combine(folder.FolderPath, "originals"), "*", SearchOption.AllDirectories);
        var found = files.ToDictionary(
            file => Guid.Parse(Path.GetFileNameWithoutExtension(file)),
            file => Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(file))));
        Assert.Equal(expected, found);
    }

    private async Task AssertWorksAsync(ApiFactory factory, MigratedDatabase database, Site site)
    {
        var uploads = new Uploads(factory, new People(database, _clock));
        using var uncle = new Device(factory) { Token = site.MemberToken };
        using var admin = new Device(factory) { Token = site.AdminToken };
        await WaitUntilReadyAsync(uploads, database, site.PhotoIds.Count);

        foreach (var photoId in site.PhotoIds)
        {
            foreach (var size in new[] { "small", "medium", "large" })
            {
                using var photo = await uncle.SendAsync(HttpMethod.Get, $"{Uploads.PATH}/{photoId}/{size}");
                if (photoId == site.UnpostedPhotoId)
                {
                    Assert.Equal(HttpStatusCode.NotFound, photo.StatusCode);
                }
                else
                {
                    Assert.Equal(HttpStatusCode.OK, photo.StatusCode);
                    Assert.Equal("image/webp", photo.Content.Headers.ContentType?.MediaType);
                }
            }
        }

        AssertSame(site.MemberAnswers, await ReadAnswersAsync(uploads, uncle, site.PostIds));
        AssertSame(site.AdminAnswers, await ReadAnswersAsync(uploads, admin, site.PostIds));

        // The rights of the application came back too
        await WriteAsync(uncle, site.CommentedPostId, "after the restore");
        await ReactAsync(uncle, site.CommentedPostId, "like");
    }

    private static void AssertSame(
        IReadOnlyDictionary<string, JsonElement> expected, IReadOnlyDictionary<string, JsonElement> actual)
    {
        Assert.All(expected, answer => Assert.True(
            JsonElement.DeepEquals(answer.Value, actual[answer.Key]),
            $"{answer.Key} was {answer.Value} and is {actual[answer.Key]}"));
    }

    /// <returns>What this person sees of the posts, by address.</returns>
    private static async Task<IReadOnlyDictionary<string, JsonElement>> ReadAnswersAsync(
        Uploads uploads, Device device, IEnumerable<Guid> postIds)
    {
        var paths = postIds.SelectMany(id => new[] { $"{POSTS_PATH}/{id}/comments", $"{POSTS_PATH}/{id}/reactions" })
            .Concat([POSTS_PATH, "/api/timeline", "/api/timeline/months"]);
        var answers = new Dictionary<string, JsonElement>();
        foreach (var path in paths)
        {
            using var response = await device.SendAsync(HttpMethod.Get, path);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            answers[path] = await uploads.ReadAsync(response);
        }

        return answers;
    }

    /// <remarks>
    /// Also counts the files: after a restore, the rows say "Ready" until the worker has seen that the files are
    /// missing.
    /// </remarks>
    private static Task WaitUntilReadyAsync(Uploads uploads, MigratedDatabase database, int photos)
    {
        return uploads.WaitUntilAsync(
            async () =>
            {
                await using var context = database.CreateContext();
                var ready = await context.Photos.CountAsync(photo => photo.State == PhotoState.Ready, Cancellation);
                return ready == photos && uploads.FindFiles("renditions").Length == photos * RENDITIONS;
            },
            "every photo is ready");
    }

    private static async Task<Guid> MakeAsync(
        Uploads uploads, Device device, IReadOnlyList<Guid> photoIds, string? caption)
    {
        using var response = await device.SendAsync(
            HttpMethod.Post, POSTS_PATH, JsonContent.Create(new { requestId = Guid.NewGuid(), photoIds, caption }));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await uploads.ReadAsync(response)).GetProperty("id").GetGuid();
    }

    private static Task WriteAsync(Device device, Guid postId, string text)
    {
        return SendAsync(
            device, HttpMethod.Post, $"{POSTS_PATH}/{postId}/comments", new { requestId = Guid.NewGuid(), text });
    }

    private static Task ReactAsync(Device device, Guid postId, string kind)
    {
        return SendAsync(device, HttpMethod.Put, $"{POSTS_PATH}/{postId}/reaction", new { kind });
    }

    private static async Task SendAsync(Device device, HttpMethod method, string path, object body)
    {
        using var response = await device.SendAsync(method, path, JsonContent.Create(body));
        Assert.True(response.IsSuccessStatusCode, $"{method} {path} answered {response.StatusCode}");
    }

    private static async Task RenameAsync(MigratedDatabase database, Guid memberId, string name)
    {
        await using var context = database.CreateContext();
        Assert.Equal(1, await context.Database.ExecuteSqlAsync(
            $"UPDATE members SET name = {name} WHERE id = {memberId}", Cancellation));
    }

    /// <summary>
    /// What was on the site when it was backed up.
    /// </summary>
    private sealed record Site(
        IReadOnlyList<Guid> PhotoIds,
        Guid UnpostedPhotoId,
        Guid CommentedPostId,
        string MemberToken,
        string AdminToken,
        IReadOnlyDictionary<string, JsonElement> MemberAnswers,
        IReadOnlyDictionary<string, JsonElement> AdminAnswers,
        IReadOnlyList<Guid> PostIds);
}
