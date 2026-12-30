using Microsoft.AspNetCore.HttpOverrides;

namespace Gandrius.Api.Hosting;

internal static class ContainerHosting
{
    // The host kills a container 30 seconds after asking it to stop, so requests get slightly less to finish.
    private static readonly TimeSpan ShutdownTimeout = TimeSpan.FromSeconds(25);

    /// <summary>
    /// Listens on the port named by PORT, when the host sets one, and finishes open requests before stopping. On Vercel,
    /// <c>UseForwardedHeaders</c> then finds the visitor's own address.
    /// </summary>
    public static void AddContainerHosting(this WebApplicationBuilder builder)
    {
        if (builder.Configuration["PORT"] is { Length: > 0 } port)
        {
            builder.WebHost.UseSetting(WebHostDefaults.HttpPortsKey, port);
        }

        // Every request comes from Vercel's proxy, which has no fixed address. It replaces this header when a visitor sends
        // one: https://vercel.com/docs/headers/request-headers. Elsewhere anyone could make an address up.
        if (builder.Configuration["VERCEL"] == "1")
        {
            builder.Services.Configure<ForwardedHeadersOptions>(options =>
            {
                options.ForwardedHeaders = ForwardedHeaders.XForwardedFor;
                options.KnownIPNetworks.Clear();
                options.KnownProxies.Clear();
            });
        }

        builder.Services.Configure<HostOptions>(options => options.ShutdownTimeout = ShutdownTimeout);
    }
}
