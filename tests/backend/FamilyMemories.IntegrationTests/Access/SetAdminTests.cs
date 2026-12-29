using System.Diagnostics;
using System.Net;
using FamilyMemories.Api.Access;
using FamilyMemories.Application.Access;
using FamilyMemories.Domain.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace FamilyMemories.IntegrationTests.Access;

/// <summary>
/// The command that creates or replaces the Admin (SPEC-004 AT-401, AT-414; plan §5).
/// </summary>
[Collection(typeof(StartedProgramCollection))]
public sealed class SetAdminTests : IAsyncLifetime
{
    private const string OTHER_USERNAME = "another-admin";
    private const string OTHER_PASSWORD = "another invented password";
    private const string MISTYPED_PASSWORD = "a mistyped password";
    private const string SHORTEST_PASSWORD = "12 letters..";

    private readonly MigratedDatabase _database;
    private readonly ApiFactory _factory;
    private readonly People _people;

    public SetAdminTests(SharedDatabaseFixture shared)
    {
        // The clock stands still, so ending the sessions must not depend on the time
        var clock = new TestClock();
        _database = new MigratedDatabase(shared);
        _factory = new ApiFactory(_database.ConnectionString) { Clock = clock };
        _people = new People(_database, clock);
    }

    public ValueTask InitializeAsync()
    {
        return _database.InitializeAsync();
    }

    public async ValueTask DisposeAsync()
    {
        await _factory.DisposeAsync();
        await _database.DisposeAsync();
    }

    [Fact]
    public async Task Run_FirstTime_CreatesTheAdmin()
    {
        var (exitCode, _) = await RunAsync(AdminAccount.USERNAME, AdminAccount.PASSWORD, AdminAccount.PASSWORD);

        Assert.Equal(0, exitCode);
        Assert.Equal(
            HttpStatusCode.OK, await TrySignInAsync(AdminAccount.USERNAME, AdminAccount.PASSWORD));
        var admin = await FindAdminAsync();
        Assert.DoesNotContain(AdminAccount.PASSWORD, admin!.PasswordHash, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Run_Again_ReplacesBothValuesAndSignsTheAdminOutEverywhere()
    {
        await RunAsync(AdminAccount.USERNAME, AdminAccount.PASSWORD, AdminAccount.PASSWORD);
        var account = new AdminAccount(_factory);
        using var first = await account.SignInAsync();
        using var second = await account.SignInAsync();
        using var person = new Device(_factory);
        var (_, code) = await _people.AddAsync();
        using var entered = await person.EnterAsync(code);
        var id = (await FindAdminAsync())!.Id;

        var (exitCode, _) = await RunAsync(OTHER_USERNAME, OTHER_PASSWORD, OTHER_PASSWORD);

        Assert.Equal(0, exitCode);
        await AssertMeAsync(first, HttpStatusCode.Unauthorized);
        await AssertMeAsync(second, HttpStatusCode.Unauthorized);
        await AssertMeAsync(person, HttpStatusCode.OK);
        Assert.Equal(
            HttpStatusCode.Unauthorized, await TrySignInAsync(AdminAccount.USERNAME, AdminAccount.PASSWORD));
        Assert.Equal(HttpStatusCode.Unauthorized, await TrySignInAsync(AdminAccount.USERNAME, OTHER_PASSWORD));
        Assert.Equal(HttpStatusCode.Unauthorized, await TrySignInAsync(OTHER_USERNAME, AdminAccount.PASSWORD));
        Assert.Equal(HttpStatusCode.OK, await TrySignInAsync(OTHER_USERNAME, OTHER_PASSWORD));

        // Still the same member, so what belongs to the Admin stays theirs
        Assert.Equal(id, (await FindAdminAsync())!.Id);
    }

    [Theory]
    [InlineData(OTHER_USERNAME, "11 letters.", "11 letters.")]
    [InlineData(OTHER_USERNAME, OTHER_PASSWORD, "a different password")]
    [InlineData("  ", OTHER_PASSWORD, OTHER_PASSWORD)]
    public async Task Run_WithARefusedAnswer_ChangesNothing(string username, string password, string repeated)
    {
        var (firstExitCode, _) = await RunAsync(username, password, repeated);
        Assert.Equal(1, firstExitCode);
        Assert.Null(await FindAdminAsync());

        await RunAsync(AdminAccount.USERNAME, AdminAccount.PASSWORD, AdminAccount.PASSWORD);
        using var device = await new AdminAccount(_factory).SignInAsync();
        var (secondExitCode, terminal) = await RunAsync(username, password, repeated);

        Assert.Equal(1, secondExitCode);
        Assert.Contains("Nothing was changed", terminal.Shown[^1], StringComparison.Ordinal);
        await AssertMeAsync(device, HttpStatusCode.OK);
        Assert.Equal(
            HttpStatusCode.OK, await TrySignInAsync(AdminAccount.USERNAME, AdminAccount.PASSWORD));
    }

    [Fact]
    public async Task Run_With12Characters_IsAccepted()
    {
        var (exitCode, _) = await RunAsync(AdminAccount.USERNAME, SHORTEST_PASSWORD, SHORTEST_PASSWORD);

        Assert.Equal(0, exitCode);
    }

    [Fact]
    public async Task Run_HidesThePassword_AndNeitherShowsNorLogsIt()
    {
        var (_, refused) = await RunAsync(AdminAccount.USERNAME, AdminAccount.PASSWORD, MISTYPED_PASSWORD);
        var (_, accepted) = await RunAsync(AdminAccount.USERNAME, AdminAccount.PASSWORD, AdminAccount.PASSWORD);

        var passwordHash = (await FindAdminAsync())!.PasswordHash!;
        Assert.Equal([false, true, true], accepted.HiddenAnswers);
        var logs = _factory.Logs.Entries.Select(entry => $"{entry.Message} {entry.Exception}").ToList();
        Assert.NotEmpty(logs);
        foreach (var text in logs.Concat(refused.Shown).Concat(accepted.Shown))
        {
            foreach (var secret in new[] { AdminAccount.PASSWORD, MISTYPED_PASSWORD, passwordHash })
            {
                Assert.DoesNotContain(secret, text, StringComparison.Ordinal);
            }
        }
    }

    /// <summary>
    /// The real program. Its input is not a keyboard here, so nothing could be hidden and it must refuse.
    /// </summary>
    [Fact]
    public async Task Program_WithSetAdmin_StopsWithoutStartingTheSite()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        using var process = new Process();
        process.StartInfo = new ProcessStartInfo("dotnet", [typeof(Program).Assembly.Location, "set-admin"])
        {
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        process.StartInfo.Environment["ConnectionStrings__Database"] = _database.ConnectionString;
        process.StartInfo.Environment["ASPNETCORE_URLS"] = "http://127.0.0.1:0";
        process.Start();
        try
        {
            var output = process.StandardOutput.ReadToEndAsync(cancellationToken);
            await process.WaitForExitAsync(cancellationToken).WaitAsync(TimeSpan.FromSeconds(60), cancellationToken);

            Assert.Equal(1, process.ExitCode);
            Assert.Contains("terminal", await output, StringComparison.Ordinal);
            Assert.DoesNotContain("listening", await output, StringComparison.Ordinal);
            Assert.Null(await FindAdminAsync());
        }
        finally
        {
            process.Kill();
        }
    }

    private async Task<(int ExitCode, FakeTerminal Terminal)> RunAsync(params string[] answers)
    {
        var terminal = new FakeTerminal(answers);
        await using var scope = _factory.Services.CreateAsyncScope();
        var command = new SetAdminCommand(scope.ServiceProvider.GetRequiredService<AdminService>(), terminal);
        return (await command.RunAsync(TestContext.Current.CancellationToken), terminal);
    }

    private async Task<HttpStatusCode> TrySignInAsync(string username, string password)
    {
        using var device = new Device(_factory);
        using var response = await device.SignInAsync(username, password);
        return response.StatusCode;
    }

    private async Task<Member?> FindAdminAsync()
    {
        await using var context = _database.CreateContext();
        return await context.Members.SingleOrDefaultAsync(
            member => member.Role == MemberRole.Admin, TestContext.Current.CancellationToken);
    }

    private async Task AssertMeAsync(Device device, HttpStatusCode expected)
    {
        using var response = await device.SendAsync(HttpMethod.Get, Device.ME_PATH);
        Assert.Equal(expected, response.StatusCode);
    }
}
