using Gandrius.Api.Course;
using Gandrius.Api.Health;
using Gandrius.Api.Hosting;
using Gandrius.Application;
using Gandrius.Infrastructure;

var isCommand = CourseCommands.IsCommand(args);
var builder = WebApplication.CreateBuilder(args);
builder.AddContainerHosting();
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();
builder.Services.AddApplication();
builder.Services.AddInfrastructure(direct: isCommand);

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
