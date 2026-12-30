using Microsoft.Extensions.Primitives;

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

    private static bool ChangesSomething(string method) =>
        !HttpMethods.IsGet(method) && !HttpMethods.IsHead(method) && !HttpMethods.IsOptions(method);

    /// <summary>Browsers always send one of these with a change, and a page can't alter them. Other programs send neither.</summary>
    private static bool IsFromAnotherSite(HttpRequest request)
    {
        if (request.Headers.TryGetValue("Sec-Fetch-Site", out var site))
        {
            return site != "same-origin" && site != "none";
        }

        // The scheme isn't compared: behind the host's proxy, every request seems to be http.
        return !StringValues.IsNullOrEmpty(request.Headers.Origin)
            && !(Uri.TryCreate(request.Headers.Origin, UriKind.Absolute, out var origin)
                && origin.Authority == request.Host.Value);
    }
}
