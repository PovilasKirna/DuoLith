namespace Gandrius.Api.Hosting;

internal static class Caching
{
    /// <summary>For answers that belong to one person.</summary>
    public static RouteGroupBuilder NeverCache(this RouteGroupBuilder group) =>
        group.AddEndpointFilter((context, next) =>
        {
            context.HttpContext.Response.Headers.CacheControl = "private, no-store";
            return next(context);
        });
}
