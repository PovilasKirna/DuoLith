using Npgsql;

namespace Gandrius.Tests.Support;

/// <summary>A database of its own for one test class, on the server that TEST_DATABASE_URL points to.</summary>
public sealed class TestDatabase : IAsyncLifetime
{
    private const string Variable = "TEST_DATABASE_URL";

    private static readonly string? Server = Environment.GetEnvironmentVariable(Variable);

    private readonly string _name = $"gandrius_test_{Guid.NewGuid():N}";

    public static bool IsAvailable => !string.IsNullOrEmpty(Server);

    /// <summary>CI must never pass because these tests were left out.</summary>
    public static bool IsRequired => !string.IsNullOrEmpty(Environment.GetEnvironmentVariable("CI"));

    public string Url => UrlOf(_name);

    /// <summary>For looking at the database without going through the code that's being tested.</summary>
    public string ConnectionString => ConnectionStringOf(_name);

    public async Task InitializeAsync()
    {
        if (IsAvailable)
        {
            await ExecuteAsync(ConnectionStringOf("postgres"), $"CREATE DATABASE {_name}");
        }
        else if (IsRequired)
        {
            throw new InvalidOperationException($"{Variable} isn't set, and on CI the tests that need Postgres must run.");
        }
    }

    public async Task DisposeAsync()
    {
        if (IsAvailable)
        {
            await ExecuteAsync(ConnectionStringOf("postgres"), $"DROP DATABASE {_name} WITH (FORCE)");
        }
    }

    public Task ExecuteAsync(string sql) => ExecuteAsync(ConnectionString, sql);

    public async Task<T> QueryAsync<T>(string sql)
    {
        await using var source = NpgsqlDataSource.Create(ConnectionString);
        await using var command = source.CreateCommand(sql);
        return (T)(await command.ExecuteScalarAsync())!;
    }

    private static async Task ExecuteAsync(string connection, string sql)
    {
        await using var source = NpgsqlDataSource.Create(connection);
        await using var command = source.CreateCommand(sql);
        await command.ExecuteNonQueryAsync();
    }

    private static string UrlOf(string database) => new UriBuilder(Server!) { Path = database }.Uri.AbsoluteUri;

    private static string ConnectionStringOf(string database)
    {
        var url = new Uri(Server!);
        var login = url.UserInfo.Split(':', 2).Select(Uri.UnescapeDataString).ToArray();
        return new NpgsqlConnectionStringBuilder
        {
            Host = url.Host,
            Port = url.Port > 0 ? url.Port : 5432,
            Username = login[0],
            Password = login.ElementAtOrDefault(1),
            Database = database,
        }.ConnectionString;
    }
}
