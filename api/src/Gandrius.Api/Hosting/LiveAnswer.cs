using Microsoft.Net.Http.Headers;

namespace Gandrius.Api.Hosting;

/// <summary>For what everyone gets the same, until it changes on the site.</summary>
internal static class LiveAnswer
{
    private const string AskEveryTime = "public, no-cache";

    // Only for Vercel's CDN. The container stops half a minute after the last request and needs about three seconds to
    // answer again. So the CDN sends the copy it has, and asks for a new one afterwards when that is over a minute old.
    // The first visitor after a change can still get what was there before.
    private const string CdnHeader = "Vercel-CDN-Cache-Control";
    private const string NowAndRefreshLater = "max-age=60, stale-while-revalidate=31536000";

    // A new build may put the same content in another shape, so it must not confirm what an older one sent.
    private static readonly string Build = typeof(LiveAnswer).Module.ModuleVersionId.ToString("N");

    /// <summary>Writes the headers. True when the browser has this version already, and the answer is a 304.</summary>
    /// <param name="version">Another one for other content.</param>
    public static bool IsAlreadyThere(this HttpContext context, string version)
    {
        var tag = new EntityTagHeaderValue($"\"{version}-{Build[..8]}\"");
        context.Response.GetTypedHeaders().ETag = tag;
        context.Response.Headers.CacheControl = AskEveryTime;
        if (context.Request.GetTypedHeaders().IfNoneMatch.Any(known => known.Compare(tag, useStrongComparison: false)))
        {
            return true;
        }

        context.Response.Headers[CdnHeader] = NowAndRefreshLater;
        return false;
    }
}
