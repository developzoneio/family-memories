using System.Net;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;

namespace FamilyMemories.IntegrationTests.Errors;

/// <summary>
/// An unexpected error becomes HTTP 500 Problem Details without the exception's details (SPEC-001 AT-004; Backend
/// Design API-05, ERR-02).
/// </summary>
/// <remarks>
/// The throwing endpoint exists only in this test host; the production API gains no endpoint.
/// </remarks>
public sealed class UnhandledExceptionTests(SharedDatabaseFixture database)
{
    private const string THROWING_PATH = "/test/unhandled-exception";
    private const string EXCEPTION_MESSAGE = "fm-probe-exception-message-5Tz";

    [Fact]
    public async Task Get_EndpointThatThrows_Returns500ProblemDetailsWithoutDetails()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        using var baseFactory = new ApiFactory(database.ConnectionString);
        using var factory = baseFactory.WithWebHostBuilder(builder =>
            builder.ConfigureServices(services =>
                services.AddSingleton<IStartupFilter, ThrowingEndpointStartupFilter>()));
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(THROWING_PATH, cancellationToken);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var body = await response.Content.ReadAsStringAsync(cancellationToken);
        Assert.DoesNotContain(EXCEPTION_MESSAGE, body, StringComparison.Ordinal);
        Assert.DoesNotContain(nameof(SimulatedFailureException), body, StringComparison.Ordinal);
        Assert.DoesNotContain("   at ", body, StringComparison.Ordinal);
    }

    /// <summary>
    /// Adds a throwing branch after the API's own pipeline, so the API's exception handling wraps it.
    /// </summary>
    private sealed class ThrowingEndpointStartupFilter : IStartupFilter
    {
        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next)
        {
            return app =>
            {
                next(app);
                app.Map(THROWING_PATH, branch => branch.Run(Throw));
            };
        }

        private Task Throw(HttpContext context)
        {
            throw new SimulatedFailureException(EXCEPTION_MESSAGE);
        }
    }

    private sealed class SimulatedFailureException(string message) : Exception(message)
    {
    }
}
