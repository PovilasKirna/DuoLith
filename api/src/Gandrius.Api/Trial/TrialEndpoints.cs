namespace Gandrius.Api.Trial;

internal static class TrialEndpoints
{
    /// <summary>Only the test site has these addresses.</summary>
    public static void MapTrial(this IEndpointRouteBuilder api, IConfiguration configuration)
    {
        if (configuration["VERCEL_ENV"] != "preview")
        {
            return;
        }

        api.MapGet("/trial/start", RunChain.StartAsync).ExcludeFromDescription();
        api.MapPost("/trial/run", RunChain.RunAsync).ExcludeFromDescription();
    }
}
