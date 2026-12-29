using System.Reflection;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Health;

internal static class HealthEndpoints
{
    // The version is followed by "+" and the commit it was built from, when the build knows it.
    private static readonly HealthResponse Healthy = new(
        "healthy",
        typeof(HealthEndpoints).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()!.InformationalVersion);

    public static void MapHealth(this IEndpointRouteBuilder routes) =>
        routes.MapGet("/health", Ok<HealthResponse> () => TypedResults.Ok(Healthy))
            .WithName("GetHealth")
            .WithTags("Health")
            .WithSummary("Says whether the API is running, and which version.");
}
