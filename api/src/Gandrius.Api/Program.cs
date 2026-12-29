using System.Text.Json.Serialization;
using Gandrius.Api.Course;
using Gandrius.Api.Health;
using Gandrius.Api.Hosting;
using Gandrius.Application;
using Gandrius.Infrastructure;

var isCommand = CourseCommands.IsCommand(args);
var builder = WebApplication.CreateBuilder(args);
builder.AddContainerHosting();
builder.Services.AddOpenApi(options => options.RequireItemKind());

// Numbers are only numbers. By default they can also be sent as text, and the generated client would allow for that.
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.NumberHandling = JsonNumberHandling.Strict);
builder.Services.AddProblemDetails();
builder.Services.AddApplication();
builder.Services.AddInfrastructure(direct: isCommand);
builder.Services.AddSingleton<CourseSetup>();

var app = builder.Build();
if (isCommand)
{
    return await CourseCommands.RunAsync(app.Services, args, Console.Out);
}

app.UseExceptionHandler();
app.UseStatusCodePages();

var api = app.MapGroup("/api");
api.MapOpenApi("/openapi/{documentName}.json");
api.MapHealth();
api.MapCourse();

app.Run();
return 0;
