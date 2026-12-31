using System.Net;
using System.Text.Json;
using Gandrius.Application.Recordings;
using Gandrius.Infrastructure.Recordings;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Infrastructure.Tests.Recordings;

/// <summary>None of them asks ElevenLabs, because that costs credits.</summary>
public sealed class ElevenLabsTests : IDisposable
{
    private const string Key = "a-secret-key";

    private readonly FakeApi _api = new();

    public void Dispose() => _api.Dispose();

    [Fact]
    public async Task RimaReadsALine()
    {
        _api.Answer = () => Sound("abc", credits: "9");

        var speech = await ReadAsync("Su gimtadieniu!", Voice.Rima);

        Assert.Equal("abc"u8.ToArray(), speech.Mp3.ToArray());
        Assert.Equal(9, speech.Credits);
        var (request, body) = Assert.Single(_api.Requests);
        Assert.Equal(HttpMethod.Post, request.Method);
        Assert.Equal(
            "https://api.elevenlabs.io/v1/text-to-speech/FJ2AKho02ERpPiChMTcY?output_format=mp3_44100_64",
            request.RequestUri!.ToString());
        Assert.Equal(Key, Assert.Single(request.Headers.GetValues("xi-api-key")));
        var sent = JsonSerializer.Deserialize<Dictionary<string, string>>(body)!;
        Assert.Equal(
            new Dictionary<string, string>
            {
                ["text"] = "Su gimtadieniu!",
                ["model_id"] = "eleven_v4",
                ["language_code"] = "lt",
            },
            sent);
    }

    [Fact]
    public async Task EveryVoiceIsAnotherOne()
    {
        var voices = Enum.GetValues<Voice>();
        foreach (var voice in voices)
        {
            await ReadAsync("Kava.", voice);
        }

        Assert.Equal(voices.Length, _api.Requests.Select(sent => sent.Request.RequestUri).Distinct().Count());
    }

    [Fact]
    public async Task WithoutAPriceInTheAnswerItIsOneCreditForEachLetter() =>
        Assert.Equal(5, (await ReadAsync("Kava.", Voice.Zilvinas)).Credits);

    [Theory]
    [InlineData(401, """{ "detail": { "status": "quota_exceeded" } }""", SpeechProblem.NoCredits, "401 quota_exceeded")]
    [InlineData(401, """{ "detail": { "code": "refused", "status": "quota_exceeded" } }""", SpeechProblem.NoCredits, "401 refused")]
    [InlineData(402, """{ "detail": { "code": "paid_plan_required" } }""", SpeechProblem.NoCredits, "402 paid_plan_required")]
    [InlineData(400, """{ "detail": { "code": "voice_not_found", "status": "voice_not_found" } }""", SpeechProblem.Refused, "400 voice_not_found")]
    [InlineData(422, """{ "detail": [{ "msg": "Field required" }] }""", SpeechProblem.Refused, "422")]
    [InlineData(429, "[]", SpeechProblem.Refused, "429")]
    [InlineData(503, "Not even JSON", SpeechProblem.NoAnswer, "503")]
    public async Task ANoSaysWhy(int status, string answer, SpeechProblem problem, string reason)
    {
        _api.Answer = () => new HttpResponseMessage((HttpStatusCode)status) { Content = new StringContent(answer) };

        var error = await Assert.ThrowsAsync<SpeechNotMadeException>(() => ReadAsync("Kava.", Voice.Rima));

        Assert.Equal(problem, error.Problem);
        Assert.EndsWith($": {reason}", error.Message, StringComparison.Ordinal);
        Assert.DoesNotContain(Key, error.ToString(), StringComparison.Ordinal);

        // It could cost credits a second time.
        Assert.Single(_api.Requests);
    }

    [Fact]
    public async Task AnAnswerWithoutASoundIsNone()
    {
        _api.Answer = () => Sound("");

        var error = await Assert.ThrowsAsync<SpeechNotMadeException>(() => ReadAsync("Kava.", Voice.Rima));

        Assert.Equal(SpeechProblem.NoAnswer, error.Problem);
    }

    [Fact]
    public async Task ADroppedConnectionIsNotTriedAgain()
    {
        _api.Answer = () => throw new HttpRequestException("No connection");

        var error = await Assert.ThrowsAsync<SpeechNotMadeException>(() => ReadAsync("Kava.", Voice.Rima));

        Assert.Equal(SpeechProblem.NoAnswer, error.Problem);
        Assert.Single(_api.Requests);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public async Task WithoutAKeyNothingIsSent(string? key)
    {
        Assert.False(Speech(key).CanMake);
        Assert.True(Speech(Key).CanMake);

        await Assert.ThrowsAsync<SpeechNotMadeException>(() => Speech(key).ReadAsync("Kava.", Voice.Rima, default));

        Assert.Empty(_api.Requests);
    }

    private static HttpResponseMessage Sound(string content, string? credits = null)
    {
        var response = new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(content) };
        if (credits is not null)
        {
            response.Headers.Add("character-cost", credits);
        }

        return response;
    }

    private Task<Speech> ReadAsync(string text, Voice voice) => Speech(Key).ReadAsync(text, voice, default);

    private ISpeechMaker Speech(string? key)
    {
        var services = new ServiceCollection()
            .AddSingleton<IConfiguration>(new ConfigurationBuilder()
                .AddInMemoryCollection([new("ELEVENLABS_API_KEY", key)]).Build())
            .AddRecordings();
        services.AddHttpClient<ISpeechMaker, ElevenLabs>().ConfigurePrimaryHttpMessageHandler(() => _api);
        return services.BuildServiceProvider().GetRequiredService<ISpeechMaker>();
    }

    private sealed class FakeApi : HttpMessageHandler
    {
        public Func<HttpResponseMessage> Answer { get; set; } = () => Sound("abc");

        public List<(HttpRequestMessage Request, string Body)> Requests { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add((request, await request.Content!.ReadAsStringAsync(cancellationToken)));
            return Answer();
        }
    }
}
