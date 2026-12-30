using Gandrius.Application.Accounts;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Gandrius.Infrastructure.Accounts;

/// <summary>Removes codes after a day, also when nobody asks for a new one.</summary>
internal sealed partial class ForgetEmailCodes(
    IServiceScopeFactory scopes, TimeProvider clock, ILogger<ForgetEmailCodes> logger) : BackgroundService
{
    /// <summary>The first requests come first. Every build also starts the API for a moment, without a database.</summary>
    private static readonly TimeSpan First = TimeSpan.FromMinutes(1);

    private static readonly TimeSpan Next = TimeSpan.FromHours(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        for (var pause = First; ; pause = Next)
        {
            await Task.Delay(pause, clock, stoppingToken);
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var codes = scope.ServiceProvider.GetRequiredService<IEmailCodeStore>();
                await codes.ForgetOldAsync(clock.GetUtcNow(), stoppingToken);
            }
            catch (Exception error) when (!stoppingToken.IsCancellationRequested)
            {
                // An error here would stop the whole API.
                LogFailed(error);
            }
        }
    }

    [LoggerMessage(LogLevel.Warning, "Old email codes couldn't be removed. The next try is in an hour")]
    private partial void LogFailed(Exception error);
}
