using FamilyMemories.Application.Posts;

namespace FamilyMemories.Api.Posts;

/// <summary>
/// Registers the posts (SPEC-007). A static class only because C# requires one for extension methods (Backend Design
/// CON-05).
/// </summary>
public static class PostServiceCollectionExtensions
{
    public static IServiceCollection AddPosts(this IServiceCollection services)
    {
        services.AddScoped<PostService>();
        return services;
    }
}
