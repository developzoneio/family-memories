using FamilyMemories.Application.Access;
using FamilyMemories.Application.Photos;
using FamilyMemories.Application.Posts;
using FamilyMemories.Domain.Photos;
using FamilyMemories.Infrastructure.Persistence;
using FamilyMemories.Infrastructure.Photos;
using FamilyMemories.Infrastructure.Security;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace FamilyMemories.Infrastructure;

/// <summary>
/// Registers the Infrastructure services. A static class only because C# requires one for extension methods
/// (Backend Design CON-05).
/// </summary>
public static class InfrastructureServiceCollectionExtensions
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services)
    {
        // Read lazily from the final configuration, so environment variables and test settings override files
        services.AddOptions<DatabaseOptions>()
            .Configure<IConfiguration>((options, configuration) =>
                options.ConnectionString = configuration.GetConnectionString(DatabaseOptions.CONNECTION_STRING_NAME))
            .ValidateOnStart();
        services.AddSingleton<IValidateOptions<DatabaseOptions>, DatabaseOptionsValidator>();

        // Migrations are applied only by an explicit 'dotnet ef database update', never here (Backend Design STK-06)
        services.AddDbContext<FamilyMemoriesDbContext>((serviceProvider, builder) =>
            builder.UseNpgsql(serviceProvider.GetRequiredService<IOptions<DatabaseOptions>>().Value.ConnectionString));

        services.AddScoped<IAccessStore, AccessStore>();
        services.AddScoped<IPostStore, PostStore>();
        services.AddScoped<ICommentStore, CommentStore>();
        services.AddScoped<IReactionStore, ReactionStore>();
        services.AddSingleton<IPasswordHasher, IdentityPasswordHasher>();

        AddPhotos(services);
        return services;
    }

    private static void AddPhotos(IServiceCollection services)
    {
        services.AddOptions<PhotoStorageOptions>()
            .Configure<IConfiguration>((options, configuration) =>
                options.Folder = configuration[PhotoStorageOptions.FOLDER_KEY])
            .ValidateOnStart();
        services.AddSingleton<IValidateOptions<PhotoStorageOptions>, PhotoStorageOptionsValidator>();
        services.AddHostedService<IncomingCleanup>();
        services.AddSingleton<PhotoPaths>();
        services.AddSingleton<IPhotoStorage, PhotoStorage>();
        services.AddSingleton<IPhotoDisk, PhotoDisk>();
        services.AddSingleton<IPhotoRenderer, MagickPhotoRenderer>();
        services.AddScoped<IPhotoStore, PhotoStore>();
        services.AddScoped<PhotoRenditionQueue>();
    }
}
