using System.Diagnostics;
using FamilyMemories.IntegrationTests.Infrastructure;
using ImageMagick;

namespace FamilyMemories.IntegrationTests.Photos;

/// <summary>
/// The command that proves HEIC photos can be read (SPEC-005 T5-101; plan DEC-511).
/// </summary>
[Collection(typeof(StartedProgramCollection))]
public sealed class CheckPhotoTests : IDisposable
{
    private const string COMMAND = "check-photo";
    private const int SUCCESS = 0;
    private const int FAILURE = 1;

    private readonly TemporaryFolder _folder = new();

    private static string HeicPhoto => Path.Combine(AppContext.BaseDirectory, "Photos", "portrait.heic");

    public void Dispose()
    {
        _folder.Dispose();
    }

    [Fact]
    public async Task Program_WithAHeicPhoto_ReportsItsUprightSizeWithoutAnySetting()
    {
        var (exitCode, output) = await RunAsync(COMMAND, HeicPhoto);

        Assert.True(exitCode == SUCCESS, output);
        Assert.Contains("3024 x 4032 px", output, StringComparison.Ordinal);
        Assert.Contains("1536 x 2048 px", output, StringComparison.Ordinal);
        Assert.DoesNotContain("listening", output, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Program_WithAWebPFile_WritesThePhotoUprightAndWithoutMetadata()
    {
        var result = Path.Combine(_folder.FolderPath, "result.webp");

        var (exitCode, output) = await RunAsync(COMMAND, HeicPhoto, result);

        Assert.True(exitCode == SUCCESS, output);
        using var image = new MagickImage(result);
        Assert.Equal(MagickFormat.WebP, image.Format);
        Assert.Equal((1536u, 2048u), (image.Width, image.Height));
        Assert.Empty(image.ProfileNames);
        AssertColor(image, 100, 100, MagickColors.Red);
        AssertColor(image, 1436, 100, MagickColors.Green);
        AssertColor(image, 100, 1948, MagickColors.Blue);
        AssertColor(image, 1436, 1948, MagickColors.White);
    }

    [Fact]
    public async Task Program_WithAFileThatOnlyPretendsToBeAPhoto_FailsAndWritesNothing()
    {
        _folder.Write("pretended.heic", "not a photo");
        var result = Path.Combine(_folder.FolderPath, "result.webp");

        var (exitCode, output) = await RunAsync(
            COMMAND, Path.Combine(_folder.FolderPath, "pretended.heic"), result);

        Assert.Equal(FAILURE, exitCode);
        Assert.Contains("The photo cannot be read.", output, StringComparison.Ordinal);
        Assert.False(File.Exists(result));
    }

    [Fact]
    public async Task Program_WithoutAPhoto_ShowsHowToUseIt()
    {
        var (exitCode, output) = await RunAsync(COMMAND);

        Assert.Equal(FAILURE, exitCode);
        Assert.Contains("Use: check-photo", output, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Program_WithAnExistingWebPFile_KeepsIt()
    {
        _folder.Write("result.webp", "kept");
        var result = Path.Combine(_folder.FolderPath, "result.webp");

        var (exitCode, _) = await RunAsync(COMMAND, HeicPhoto, result);

        Assert.Equal(FAILURE, exitCode);
        Assert.Equal("kept", await File.ReadAllTextAsync(result, TestContext.Current.CancellationToken));
    }

    /// <summary>
    /// The photo is public, so it must not say where or with what it was made (SPEC-005 NFR-505).
    /// </summary>
    [Fact]
    public void HeicPhoto_HoldsNoLocationOrCamera()
    {
        using var image = new MagickImage(HeicPhoto, new MagickReadSettings { Format = MagickFormat.Heic });

        var profile = image.GetExifProfile();

        Assert.NotNull(profile);
        Assert.Equal(
            [
                ExifTag.Orientation,
                ExifTag.XResolution,
                ExifTag.YResolution,
                ExifTag.ResolutionUnit,
                ExifTag.YCbCrPositioning,
            ],
            profile.Values.Select(value => value.Tag));
        Assert.Null(image.GetXmpProfile());
        Assert.Null(image.GetIptcProfile());
    }

    // The lossy formats change a colour a little
    private static void AssertColor(MagickImage image, int x, int y, MagickColor expected)
    {
        using var pixels = image.GetPixels();
        var actual = pixels.GetPixel(x, y).ToColor()!;
        Assert.True(actual.FuzzyEquals(expected, new Percentage(5)), $"({x}, {y}) is {actual}, not {expected}");
    }

    /// <summary>
    /// The real program, with no database and no other setting.
    /// </summary>
    private async Task<(int ExitCode, string Output)> RunAsync(params string[] arguments)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        using var process = new Process();
        process.StartInfo = new ProcessStartInfo("dotnet", [typeof(Program).Assembly.Location, .. arguments])
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        process.StartInfo.Environment["ASPNETCORE_ENVIRONMENT"] = "Production";
        process.StartInfo.Environment["ASPNETCORE_URLS"] = "http://127.0.0.1:0";
        process.StartInfo.Environment.Remove("ConnectionStrings__Database");
        process.Start();
        try
        {
            var output = process.StandardOutput.ReadToEndAsync(cancellationToken);
            var error = process.StandardError.ReadToEndAsync(cancellationToken);
            await process.WaitForExitAsync(cancellationToken).WaitAsync(TimeSpan.FromSeconds(60), cancellationToken);
            return (process.ExitCode, await output + await error);
        }
        finally
        {
            process.Kill();
        }
    }
}
