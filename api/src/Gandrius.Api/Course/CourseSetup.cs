using Gandrius.Application;
using Gandrius.Infrastructure;
using Gandrius.Infrastructure.Database;

namespace Gandrius.Api.Course;

/// <summary>
/// Brings the database up to date with this deployment: its tables, and the course files in its image. The first
/// request for the course waits for it, because the host only lets a container work while it has a request.
/// </summary>
/// <remarks>
/// It happens once for each commit. Otherwise, a restart would undo "make-live", and an older container that starts
/// during a deployment would bring its older course back.
/// </remarks>
internal sealed partial class CourseSetup(IConfiguration configuration, ILogger<CourseSetup> logger) : IDisposable
{
    private readonly SemaphoreSlim _oneAtATime = new(1);
    private bool _isDone;

    /// <summary>Does nothing without COURSE_FOLDER, which only the image sets. After a failure, the next request tries again.</summary>
    public async Task FinishAsync(CancellationToken cancellationToken)
    {
        if (Volatile.Read(ref _isDone) || configuration["COURSE_FOLDER"] is not { Length: > 0 } folder)
        {
            return;
        }

        await _oneAtATime.WaitAsync(cancellationToken);
        try
        {
            if (!_isDone)
            {
                // A visitor who leaves must not stop it halfway for everyone else.
                await SetUpAsync(folder, configuration["VERCEL_GIT_COMMIT_SHA"]);
                Volatile.Write(ref _isDone, true);
            }
        }
        finally
        {
            _oneAtATime.Release();
        }
    }

    public void Dispose() => _oneAtATime.Dispose();

    private async Task SetUpAsync(string folder, string? commit)
    {
        // Services of its own, because commands go straight to the database, not through the pooler.
        await using var services = new ServiceCollection()
            .AddSingleton(configuration)
            .AddLogging()
            .AddApplication()
            .AddInfrastructure(direct: true)
            .BuildServiceProvider();
        await RunAsync(services, "migrate");
        await using var scope = services.CreateAsyncScope();
        var deployments = scope.ServiceProvider.GetRequiredService<SetUpDeployments>();
        if (commit is not null && await deployments.ContainsAsync(commit, CancellationToken.None))
        {
            return;
        }

        await RunAsync(services, "import", folder);
        await RunAsync(services, "release");
        if (commit is not null)
        {
            await deployments.AddAsync(commit, CancellationToken.None);
        }
    }

    private async Task RunAsync(IServiceProvider services, params string[] command)
    {
        await using var output = new StringWriter();
        var exitCode = await CourseCommands.RunAsync(services, command, output);
        var text = output.ToString().TrimEnd();
        if (exitCode != 0)
        {
            throw new InvalidOperationException($"The command {command[0]} failed. {text}");
        }

        LogCommand(logger, command[0], text);
    }

    [LoggerMessage(LogLevel.Information, "{Command}: {Output}")]
    private static partial void LogCommand(ILogger logger, string command, string output);
}
