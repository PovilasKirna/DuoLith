using System.ComponentModel;
using Gandrius.Application.Course;

namespace Gandrius.Api.Admin;

/// <summary>Whether the course can be changed here. While it comes from git, the next deployment would undo every change.</summary>
internal sealed class CourseEditing(ICourseEditor editor, IConfiguration configuration, IHostEnvironment environment)
{
    /// <summary>Vercel says "production" only on the live site.</summary>
    private bool IsForTrying => environment.IsDevelopment() || configuration["VERCEL_ENV"] == "preview";

    public async Task<EditingState> FindStateAsync(CancellationToken cancellationToken) =>
        await editor.FindSourceAsync(cancellationToken) == CourseSource.Panel ? EditingState.On
        : IsForTrying ? EditingState.UntilDeployment
        : EditingState.Off;
}

internal static class CourseEditingFilter
{
    /// <summary>Answers with a 409 while nobody can change the course here.</summary>
    /// <param name="refusal">What that answer says.</param>
    public static RouteGroupBuilder RefuseWhenOff(this RouteGroupBuilder endpoints, object refusal) =>
        endpoints.AddEndpointFilter(async (context, next) =>
        {
            var request = context.HttpContext;
            var editing = request.RequestServices.GetRequiredService<CourseEditing>();
            return await editing.FindStateAsync(request.RequestAborted) == EditingState.Off
                ? TypedResults.Json(refusal, statusCode: StatusCodes.Status409Conflict)
                : await next(context);
        });
}

[Description("Until-deployment is on the test site: changes work, and the next deployment replaces them.")]
internal enum EditingState
{
    On,
    UntilDeployment,
    Off,
}
