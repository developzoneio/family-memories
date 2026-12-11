using System.Net;
using FamilyMemories.Application.Access;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;

namespace FamilyMemories.IntegrationTests.Access;

/// <summary>
/// Prepares the Admin of a test.
/// </summary>
public sealed class AdminAccount(ApiFactory factory)
{
    public const string USERNAME = "invented-admin";
    public const string PASSWORD = "an invented password";

    public async Task SetAsync()
    {
        await using var scope = factory.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<AdminService>()
            .SetAsync(USERNAME, PASSWORD, TestContext.Current.CancellationToken);
    }

    /// <returns>A new device, signed in as the Admin.</returns>
    public async Task<Device> SignInAsync()
    {
        var device = new Device(factory);
        using var response = await device.SignInAsync(USERNAME, PASSWORD);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return device;
    }
}
