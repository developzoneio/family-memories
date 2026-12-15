using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using FamilyMemories.IntegrationTests.Access;
using FamilyMemories.IntegrationTests.Infrastructure;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// Sends photos as the page does, and looks at the photo folder.
/// </summary>
public sealed class Uploads(ApiFactory factory, People people)
{
    public const string PATH = "/api/photos";
    public const string MINE_PATH = "/api/photos/mine";
    public const string FIELD = "photo";

    // Distinctive, so that it is easy to find in a log
    public const string FILE_NAME = "Invented-Grandmother-in-Da-Lat-7Q2.jpg";

    /// <returns>A new person, and a device on which they entered.</returns>
    public async Task<(Guid Id, Device Device)> EnterAsync()
    {
        var (id, code) = await people.AddAsync();
        var device = new Device(factory);
        using var entered = await device.EnterAsync(code);
        Assert.Equal(HttpStatusCode.OK, entered.StatusCode);
        return (id, device);
    }

    public MultipartFormDataContent CreateForm(byte[] photo, string field = FIELD, string fileName = FILE_NAME)
    {
        var form = new MultipartFormDataContent();
        Add(form, photo, field, fileName);
        return form;
    }

    public void Add(MultipartFormDataContent form, byte[] photo, string field, string fileName)
    {
        var content = new ByteArrayContent(photo);

        // Always the same: what the browser says about the content must not matter
        content.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        form.Add(content, field, fileName);
    }

    public async Task<HttpResponseMessage> SendAsync(Device device, byte[] photo)
    {
        using var form = CreateForm(photo);
        return await device.SendAsync(HttpMethod.Post, PATH, form);
    }

    public async Task<Guid> StoreAsync(Device device, byte[] photo)
    {
        using var response = await SendAsync(device, photo);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await ReadAsync(response)).GetProperty("id").GetGuid();
    }

    public async Task<JsonElement> ReadAsync(HttpResponseMessage response)
    {
        using var document = JsonDocument.Parse(
            await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
        return document.RootElement.Clone();
    }

    public async Task AssertRefusedAsync(HttpResponseMessage response, HttpStatusCode status, string code)
    {
        Assert.Equal(status, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(code, (await ReadAsync(response)).GetProperty("code").GetString());
    }

    public string[] FindFiles(string folder)
    {
        var path = Path.Combine(factory.PhotoFolder, folder);
        return Directory.Exists(path) == true ? Directory.GetFiles(path, "*", SearchOption.AllDirectories) : [];
    }

    public async Task WaitUntilAsync(Func<Task<bool>> isTrue, string what)
    {
        for (var attempt = 0; attempt < 200; attempt++)
        {
            if (await isTrue() == true)
            {
                return;
            }

            await Task.Delay(TimeSpan.FromMilliseconds(50), TestContext.Current.CancellationToken);
        }

        Assert.Fail($"Waited too long until {what}");
    }
}
