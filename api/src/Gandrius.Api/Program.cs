using Gandrius.Api.Health;
using Gandrius.Api.Hosting;

var builder = WebApplication.CreateBuilder(args);
builder.AddContainerHosting();
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();

var app = builder.Build();
app.UseExceptionHandler();
app.UseStatusCodePages();

var api = app.MapGroup("/api");
api.MapOpenApi("/openapi/{documentName}.json");
api.MapHealth();

app.Run();
