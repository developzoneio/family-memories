using FamilyMemories.Domain.Access;
using FamilyMemories.Domain.Photos;
using FamilyMemories.Infrastructure.Persistence;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace FamilyMemories.IntegrationTests.Database;

/// <summary>
/// The database itself keeps the rules of photos (SPEC-005 FR-505, FR-513; plan §3).
/// </summary>
public sealed class PhotosTableTests(MigratedDatabase database, SharedDatabaseFixture shared)
    : IClassFixture<MigratedDatabase>
{
    private const string UPLOADER_CONSTRAINT = "FK_photos_members_uploader_id";

    private static readonly DateTimeOffset _now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task Save_NewPhoto_IsReadBackWaitingForItsRenditions()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        Photo photo;
        await using (var context = database.CreateContext())
        {
            photo = AddPhoto(context, PhotoFormat.Heic);
            await context.SaveChangesAsync(cancellationToken);
        }

        await using var other = database.CreateContext();
        var stored = await other.Photos.SingleAsync(candidate => candidate.Id == photo.Id, cancellationToken);

        Assert.Equivalent(photo, stored, strict: true);
        Assert.Equal(PhotoState.Processing, stored.State);
        Assert.Equal(0, stored.Attempts);
        Assert.Equal(_now, stored.NextAttemptAt);
    }

    [Theory]
    [InlineData(PhotoFormat.Jpeg, "jpeg")]
    [InlineData(PhotoFormat.Png, "png")]
    [InlineData(PhotoFormat.Heic, "heic")]
    public async Task Save_Format_IsStoredByItsName(PhotoFormat format, string name)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        await using var context = database.CreateContext();
        var photo = AddPhoto(context, format);
        await context.SaveChangesAsync(cancellationToken);

        var stored = await context.Database
            .SqlQuery<string>($"SELECT original_format AS \"Value\" FROM photos WHERE id = {photo.Id}")
            .SingleAsync(cancellationToken);

        Assert.Equal(name, stored);
    }

    [Fact]
    public async Task DeleteMember_WithPhotos_IsRefusedAndKeepsThePhotos()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        await using var context = database.CreateContext();
        var photo = AddPhoto(context, PhotoFormat.Jpeg);
        await context.SaveChangesAsync(cancellationToken);

        var error = await Assert.ThrowsAsync<PostgresException>(() => context.Members
            .Where(member => member.Id == photo.UploaderId)
            .ExecuteDeleteAsync(cancellationToken));

        Assert.Equal(UPLOADER_CONSTRAINT, error.ConstraintName);
        Assert.True(await context.Photos.AnyAsync(stored => stored.Id == photo.Id, cancellationToken));
    }

    [Fact]
    public async Task Save_PhotoOfNobody_IsRefused()
    {
        await using var context = database.CreateContext();
        context.Photos.Add(CreatePhoto(Guid.CreateVersion7(), PhotoFormat.Jpeg));

        var error = await Assert.ThrowsAsync<DbUpdateException>(() =>
            context.SaveChangesAsync(TestContext.Current.CancellationToken));

        Assert.Equal(UPLOADER_CONSTRAINT, Assert.IsType<PostgresException>(error.InnerException).ConstraintName);
    }

    [Theory]
    [InlineData("ix_photos_uploader_id_created_at", "(uploader_id, created_at)")]
    [InlineData("ix_photos_state_next_attempt_at", "(state, next_attempt_at)")]
    public async Task Index_ForTheListAndForTheWorker_Exists(string name, string columns)
    {
        await using var context = database.CreateContext();

        var definition = await context.Database
            .SqlQuery<string>(
                $"SELECT indexdef AS \"Value\" FROM pg_indexes WHERE tablename = 'photos' AND indexname = {name}")
            .SingleOrDefaultAsync(TestContext.Current.CancellationToken);

        Assert.EndsWith(columns, definition, StringComparison.Ordinal);
    }

    [Fact]
    public async Task ApplicationRole_UsesTheTableButCannotChangeIt()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var production = await ProductionRoleDatabase.CreateAsync(shared, cancellationToken);
        await using var context = production.CreateContext();

        var photo = AddPhoto(context, PhotoFormat.Png);
        await context.SaveChangesAsync(cancellationToken);
        Assert.Equal(1, await context.Photos.ExecuteUpdateAsync(
            setters => setters.SetProperty(stored => stored.Attempts, 1), cancellationToken));
        Assert.Equal(1, await context.Photos.CountAsync(stored => stored.Id == photo.Id, cancellationToken));
        Assert.Equal(1, await context.Photos.ExecuteDeleteAsync(cancellationToken));

        var error = await Assert.ThrowsAsync<PostgresException>(() =>
            context.Database.ExecuteSqlRawAsync("ALTER TABLE photos ADD COLUMN extra text", cancellationToken));
        Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, error.SqlState);
    }

    private static Photo AddPhoto(FamilyMemoriesDbContext context, PhotoFormat format)
    {
        var member = Member.CreatePerson("Tester", Guid.NewGuid().ToByteArray(), _now);
        var photo = CreatePhoto(member.Id, format);
        context.Members.Add(member);
        context.Photos.Add(photo);
        return photo;
    }

    private static Photo CreatePhoto(Guid uploaderId, PhotoFormat format)
    {
        var sha256 = Enumerable.Range(0, 32).Select(value => (byte)value).ToArray();
        return Photo.Store(Guid.CreateVersion7(_now), uploaderId, format, bytes: 26_214_400, sha256, _now);
    }
}
