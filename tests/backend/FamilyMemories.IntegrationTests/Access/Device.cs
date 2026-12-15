using System.Net.Http.Json;
using FamilyMemories.Api.Access;
using FamilyMemories.Api.Security;
using FamilyMemories.IntegrationTests.Infrastructure;
using Microsoft.AspNetCore.Mvc.Testing;

namespace FamilyMemories.IntegrationTests.Access;

/// <summary>
/// A browser with its own cookie and network address.
/// </summary>
/// <remarks>
/// The cookie is kept here, because the one of <see cref="HttpClient"/> would need HTTPS to send it back.
/// </remarks>
public sealed class Device(ApiFactory factory) : IDisposable
{
    public const string ENTER_PATH = "/api/access/enter";
    public const string ME_PATH = "/api/access/me";
    public const string SIGN_OUT_PATH = "/api/access/sign-out";
    public const string ADMIN_SIGN_IN_PATH = "/api/admin/sign-in";

    private readonly HttpClient _client = CreateClient(factory);

    public string Address { get; init; } = Guid.NewGuid().ToString();

    public string? Token { get; set; }

    /// <summary>
    /// Whether to send a body only after the server agrees to receive it.
    /// </summary>
    public bool WaitsBeforeSending { get; set; }

    private static HttpClient CreateClient(ApiFactory factory)
    {
        // On the real web server, the address is known once it has started
        _ = factory.Services;
        return factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            HandleCookies = false,

            // The app redirects nowhere, and following redirects would hold back a body until it is complete
            AllowAutoRedirect = false,
            BaseAddress = factory.ClientOptions.BaseAddress,
        });
    }

    public Task<HttpResponseMessage> EnterAsync(string? code)
    {
        return SendAsync(HttpMethod.Post, ENTER_PATH, JsonContent.Create(new { code }));
    }

    public Task<HttpResponseMessage> SignInAsync(string? username, string? password)
    {
        return SendAsync(HttpMethod.Post, ADMIN_SIGN_IN_PATH, JsonContent.Create(new { username, password }));
    }

    public async Task<HttpResponseMessage> SendAsync(
        HttpMethod method, string path, HttpContent? content = null, bool hasChangeHeader = true)
    {
        using var request = new HttpRequestMessage(method, path) { Content = content };
        request.Headers.Add("CF-Connecting-IP", Address);
        request.Headers.ExpectContinue = WaitsBeforeSending;
        if (hasChangeHeader == true)
        {
            request.Headers.Add(SecurityExtensions.CHANGE_HEADER, "1");
        }

        if (Token is not null)
        {
            request.Headers.Add("Cookie", $"{SessionCookie.NAME}={Token}");
        }

        var response = await _client.SendAsync(request, TestContext.Current.CancellationToken);
        if (FindSetCookie(response) is { } cookie)
        {
            Token = cookie[(SessionCookie.NAME.Length + 1)..cookie.IndexOf(';')];
        }

        return response;
    }

    public string? FindSetCookie(HttpResponseMessage response)
    {
        return response.Headers.TryGetValues("Set-Cookie", out var cookies) == true ? Assert.Single(cookies) : null;
    }

    public void Dispose()
    {
        _client.Dispose();
    }
}
