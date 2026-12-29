using System.Reflection;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Health;

internal static class HealthEndpoints
{
    private static readonly string Version =
        typeof(HealthEndpoints).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()!.InformationalVersion;

    public static void MapHealth(this IEndpointRouteBuilder routes) =>
        routes.MapGet("/health", Ok<HealthResponse> (IConfiguration configuration) =>
                TypedResults.Ok(new HealthResponse("healthy", Version, configuration["VERCEL_GIT_COMMIT_SHA"])))
            .WithName("GetHealth")
            .WithTags("Health")
            .WithSummary("Says whether the API is running, and which version.");
}
