using System.Data.Common;
using Gandrius.Api.Course;
using Gandrius.Infrastructure.Database;
using Gandrius.Tests.Support;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Api.Tests.Course;

/// <summary>The API with a database address. It runs commands, and counts what it asks the database.</summary>
public sealed class CourseApi(string databaseUrl) : WebApplicationFactory<Program>
{
    private readonly QueryCounter _queries = new();

    public async Task<(int ExitCode, string Output)> RunAsync(params string[] command)
    {
        await using var output = new StringWriter();
        return (await CourseCommands.RunAsync(Services, command, output), output.ToString());
    }

    public async Task<int> CountQueriesAsync(Func<Task> work)
    {
        var before = _queries.Count;
        await work();
        return _queries.Count - before;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        // Both, so that a test never reaches a database that the developer's own settings point to.
        builder.UseSetting("DATABASE_URL", databaseUrl);
        builder.UseSetting("DATABASE_URL_UNPOOLED", databaseUrl);
        builder.ConfigureTestServices(services =>
            services.ConfigureDbContext<GandriusDbContext>(options => options.AddInterceptors(_queries)));
    }

    private sealed class QueryCounter : DbCommandInterceptor
    {
        private int _count;

        public int Count => _count;

        public override ValueTask<DbDataReader> ReaderExecutedAsync(
            DbCommand command,
            CommandExecutedEventData eventData,
            DbDataReader result,
            CancellationToken cancellationToken = default)
        {
            Interlocked.Increment(ref _count);
            return ValueTask.FromResult(result);
        }
    }
}
