namespace Gandrius.Api.Hosting;

internal static class OnlyThisSite
{
    /// <summary>
    /// Refuses changes that a page of another site asks for. To a browser, other sites under the same domain are the same
    /// site, so SameSite cookies are sent along with their requests.
    /// </summary>
    public static void UseOnlyThisSite(this WebApplication app) =>
        app.Use((context, next) =>
        {
            if (!ChangesSomething(context.Request.Method) || !IsFromAnotherSite(context.Request))
            {
                return next(context);
            }

            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return Task.CompletedTask;
        });

    /// <summary>
    /// For endpoints where reading does something too: who asks for progress was here, and gets a newer cookie.
    /// </summary>
    public static RouteGroupBuilder ReadFromThisSiteOnly(this RouteGroupBuilder group) =>
        group.AddEndpointFilter(async (context, next) => IsFromAnotherSite(context.HttpContext.Request)
            ? TypedResults.StatusCode(StatusCodes.Status403Forbidden)
            : await next(context));

    private static bool ChangesSomething(string method) =>
        !HttpMethods.IsGet(method) && !HttpMethods.IsHead(method) && !HttpMethods.IsOptions(method);

    /// <summary>New browsers always send the first, and old ones send the second with a change. A page can't alter them.</summary>
    private static bool IsFromAnotherSite(HttpRequest request)
    {
        if (request.Headers.TryGetValue("Sec-Fetch-Site", out var site))
        {
            return site != "same-origin" && site != "none";
        }

        return request.Headers.TryGetValue("Origin", out var origin) && origin != $"{request.Scheme}://{request.Host}";
    }
}
