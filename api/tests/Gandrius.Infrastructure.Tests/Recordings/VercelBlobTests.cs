using System.Net;
using Gandrius.Application.Recordings;
using Gandrius.Infrastructure.Recordings;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Infrastructure.Tests.Recordings;

public sealed class VercelBlobTests : IDisposable
{
    private const string Key = "vercel_blob_rw_store_secret";

    private static readonly RecordingFile Abc = new("abc"u8.ToArray());

    private readonly FakeStore _store = new();

    public void Dispose() => _store.Dispose();

    [Fact]
    public async Task ASoundIsSavedUnderItsHash()
    {
        await SaveAsync();

        var (request, body) = Assert.Single(_store.Requests);
        Assert.Equal(HttpMethod.Put, request.Method);
        Assert.Equal(
            $"https://vercel.com/api/blob/?pathname=recordings/{Abc.Hash}.mp3", request.RequestUri!.ToString());
        Assert.Equal($"Bearer {Key}", request.Headers.Authorization!.ToString());
        Assert.Equal("abc"u8.ToArray(), body);
        Assert.Equal("store", Header("x-vercel-blob-store-id"));
        Assert.Equal("public", Header("x-vercel-blob-access"));
        Assert.Equal("audio/mpeg", Header("x-content-type"));

        // Another name than its hash would never be found.
        Assert.Equal("0", Header("x-add-random-suffix"));

        string Header(string name) => Assert.Single(request.Headers.GetValues(name));
    }

    [Fact]
    public async Task AProblemThatPassesIsTriedAgain()
    {
        _store.Answers.Enqueue(null);
        _store.Answers.Enqueue((HttpStatusCode.ServiceUnavailable, "Not even JSON"));

        await SaveAsync();

        Assert.Equal(3, _store.Requests.Count);
        Assert.All(_store.Requests, sent => Assert.Equal("abc"u8.ToArray(), sent.Body));
    }

    [Fact]
    public async Task AnUnknownErrorIsTriedAgainWhateverItsStatus()
    {
        _store.Answers.Enqueue((HttpStatusCode.BadRequest, """{ "error": { "code": "unknown_error" } }"""));

        await SaveAsync();

        Assert.Equal(2, _store.Requests.Count);
    }

    [Fact]
    public async Task ItGivesUpAfterThreeAttempts()
    {
        for (var attempt = 0; attempt < 4; attempt++)
        {
            _store.Answers.Enqueue((HttpStatusCode.TooManyRequests, """{ "error": { "code": "rate_limited" } }"""));
        }

        var error = await Assert.ThrowsAsync<RecordingNotSavedException>(() => SaveAsync());

        Assert.Contains("429 rate_limited", error.Message, StringComparison.Ordinal);
        Assert.Equal(3, _store.Requests.Count);
    }

    [Theory]
    [InlineData("""{ "error": { "code": "store_suspended" } }""", "403 store_suspended")]
    [InlineData("""{ "error": { "code": "forbidden", "message": "Wrong key" } }""", "403 forbidden Wrong key")]
    [InlineData("""{ "error": null }""", "403")]
    public async Task AClearNoIsNotTriedAgain(string answer, string reason)
    {
        _store.Answers.Enqueue((HttpStatusCode.Forbidden, answer));

        var error = await Assert.ThrowsAsync<RecordingNotSavedException>(() => SaveAsync());

        Assert.EndsWith(reason, error.Message, StringComparison.Ordinal);
        Assert.DoesNotContain(Key, error.ToString(), StringComparison.Ordinal);
        Assert.Single(_store.Requests);
    }

    [Fact]
    public async Task EveryPageOfTheListIsRead()
    {
        _store.Answers.Enqueue((HttpStatusCode.OK, """
            { "blobs": [{ "pathname": "recordings/a1.mp3", "size": 3 }], "cursor": "a+b", "hasMore": true }
            """));
        _store.Answers.Enqueue(null);
        _store.Answers.Enqueue((HttpStatusCode.OK, """
            { "blobs": [{ "pathname": "recordings/b2.mp3", "size": 3 }], "hasMore": false }
            """));

        Assert.Equal(["a1", "b2"], (await Files(Key).ListAsync(default)).Order());

        Assert.Equal(
            ["?limit=1000&prefix=recordings/", "?limit=1000&prefix=recordings/&cursor=a%2Bb"],
            _store.Requests.Select(sent => sent.Request.RequestUri!.Query).Distinct());
        Assert.All(_store.Requests, sent => Assert.Equal(HttpMethod.Get, sent.Request.Method));
    }

    [Theory]
    [InlineData("<html>", "Not the expected answer")]
    [InlineData("{}", "It sent something else")]
    public async Task AListThatCannotBeReadIsNotAnEmptyStore(string answer, string reason)
    {
        _store.Answers.Enqueue((HttpStatusCode.OK, answer));

        var error = await Assert.ThrowsAsync<RecordingsNotListedException>(() => Files(Key).ListAsync(default));

        Assert.EndsWith(reason, error.Message, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public async Task WithoutAKeyNothingIsSent(string? key)
    {
        Assert.False(Files(key).CanSave);
        Assert.True(Files(Key).CanSave);

        await Assert.ThrowsAsync<RecordingNotSavedException>(() => SaveAsync(key));

        Assert.Empty(_store.Requests);
    }

    private Task SaveAsync(string? key = Key) => Files(key).SaveAsync(Abc, default);

    private IRecordingFiles Files(string? key)
    {
        var services = new ServiceCollection()
            .AddSingleton<IConfiguration>(new ConfigurationBuilder()
                .AddInMemoryCollection([new("BLOB_READ_WRITE_TOKEN", key)]).Build())
            .AddRecordings();
        services.AddHttpClient<IRecordingFiles, VercelBlob>().ConfigurePrimaryHttpMessageHandler(() => _store);
        return services.BuildServiceProvider().GetRequiredService<IRecordingFiles>();
    }

    /// <summary>Gives its answers one after the other, and then says yes. Null is a connection that drops.</summary>
    private sealed class FakeStore : HttpMessageHandler
    {
        public Queue<(HttpStatusCode Status, string Body)?> Answers { get; } = new();

        public List<(HttpRequestMessage Request, byte[] Body)> Requests { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add((request, request.Content is { } sent ? await sent.ReadAsByteArrayAsync(cancellationToken) : []));
            var (status, body) = Answers.TryDequeue(out var answer)
                ? answer ?? throw new HttpRequestException("No connection")
                : (HttpStatusCode.OK, "{}");
            return new HttpResponseMessage(status) { Content = new StringContent(body) };
        }
    }
}
