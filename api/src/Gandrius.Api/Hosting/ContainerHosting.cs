namespace Gandrius.Api.Hosting;

internal static class ContainerHosting
{
    // The host kills a container 30 seconds after asking it to stop, so requests get slightly less to finish.
    private static readonly TimeSpan ShutdownTimeout = TimeSpan.FromSeconds(25);

    /// <summary>Listens on the port named by PORT, when the host sets one, and finishes open requests before stopping.</summary>
    public static void AddContainerHosting(this WebApplicationBuilder builder)
    {
        if (builder.Configuration["PORT"] is { Length: > 0 } port)
        {
            builder.WebHost.UseSetting(WebHostDefaults.HttpPortsKey, port);
        }

        builder.Services.Configure<HostOptions>(options => options.ShutdownTimeout = ShutdownTimeout);
    }
}
