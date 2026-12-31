using Gandrius.Application;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Infrastructure.Database;
using Gandrius.Tests.Support;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Infrastructure.Tests;

/// <summary>Gives every test an up-to-date database of its own.</summary>
public abstract class DatabaseTest : IAsyncLifetime
{
    private ServiceProvider? _services;

    protected TestDatabase Database { get; } = new();

    public virtual async Task InitializeAsync()
    {
        await Database.InitializeAsync();
        var services = new ServiceCollection();
        ConfigureServices(services);
        _services = services
            .AddSingleton<IConfiguration>(new ConfigurationBuilder()
                .AddInMemoryCollection([new("DATABASE_URL", Database.Url)])
                .Build())
            .AddApplication()
            .AddInfrastructure()
            .BuildServiceProvider();
        await RunAsync<DatabaseMigrator>(migrator => migrator.MigrateAsync(default));
    }

    public async Task DisposeAsync()
    {
        if (_services is not null)
        {
            await _services.DisposeAsync();
        }

        await Database.DisposeAsync();
    }

    /// <summary>For tests that need a clock of their own, or want to see what goes to the database.</summary>
    protected virtual void ConfigureServices(IServiceCollection services)
    {
    }

    /// <summary>Works as one request would: with a database context that nothing else uses.</summary>
    protected async Task<TResult> RunAsync<TService, TResult>(Func<TService, Task<TResult>> work)
        where TService : notnull
    {
        await using var scope = _services!.CreateAsyncScope();
        return await work(scope.ServiceProvider.GetRequiredService<TService>());
    }

    /// <summary>Gives a line of the draft another text.</summary>
    protected Task RewriteAsync(string lineId, LineContent content) => RunAsync<ICourseDraftStore>(drafts =>
        RunAsync<ICourseEditor>(editor => editor.RewriteAsync(drafts, lineId, content)));

    protected Task RunAsync<TService>(Func<TService, Task> work)
        where TService : notnull =>
        RunAsync<TService, bool>(async service =>
        {
            await work(service);
            return true;
        });
}
