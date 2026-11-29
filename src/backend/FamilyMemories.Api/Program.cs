var builder = WebApplication.CreateBuilder(args);

var app = builder.Build();

app.Run();

// Exposes the entry point to WebApplicationFactory in the integration tests
public partial class Program
{
}
