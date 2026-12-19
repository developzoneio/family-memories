using FamilyMemories.Application.Photos;
using FamilyMemories.Domain.Photos;

namespace FamilyMemories.Api.Photos;

/// <summary>
/// Registers the photos (SPEC-005). A static class only because C# requires one for extension methods (Backend Design
/// CON-05).
/// </summary>
public static class PhotoServiceCollectionExtensions
{
    public static IServiceCollection AddPhotos(this IServiceCollection services)
    {
        services.AddSingleton<PhotoFormatDetector>();
        services.AddSingleton<PhotoLimits>();
        services.AddSingleton<FreeSpaceLimits>();
        services.AddSingleton<RetrySchedule>();
        services.AddSingleton<PhotoRenditionWakeup>();
        services.AddHostedService<PhotoRenditionWorker>();
        services.AddScoped<PhotoService>();
        services.AddScoped<CheckPhotoCommand>();
        return services;
    }
}
