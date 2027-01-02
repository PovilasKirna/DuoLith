namespace Gandrius.Api.Trial;

internal static class TrialEndpoints
{
    public static void AddTrial(this IServiceCollection services)
    {
        services.AddSingleton<RunChain>();
        // A redirect would lead to the sign-in, and the next run wouldn't begin.
        services.AddHttpClient(nameof(RunChain))
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { AllowAutoRedirect = false });
    }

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
