using FamilyMemories.Infrastructure;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddInfrastructure();

var app = builder.Build();

app.Run();

// Exposes the entry point to WebApplicationFactory in the integration tests
public partial class Program
{
}
