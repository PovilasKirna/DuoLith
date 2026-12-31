using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Gandrius.Application.Recordings;
using Microsoft.Extensions.Configuration;

namespace Gandrius.Infrastructure.Recordings;

internal sealed class ElevenLabs(HttpClient api, IConfiguration configuration) : ISpeechMaker
{
    /// <summary>A key only for this server, that can only make speech and has a limit of credits.</summary>
    public const string Key = "ELEVENLABS_API_KEY";

    public bool CanMake => !string.IsNullOrEmpty(configuration[Key]);

    public static void Configure(HttpClient client)
    {
        client.BaseAddress = new Uri("https://api.elevenlabs.io/v1/");
        client.Timeout = TimeSpan.FromSeconds(45);
    }

    public async Task<Speech> ReadAsync(string text, Voice voice, CancellationToken cancellationToken)
    {
        var key = configuration[Key];
        if (string.IsNullOrEmpty(key))
        {
            throw new SpeechNotMadeException(SpeechProblem.Refused, $"{Key} isn't set");
        }

        using var request = new HttpRequestMessage(
            HttpMethod.Post, $"text-to-speech/{IdOf(voice)}?output_format=mp3_44100_64")
        {
            Content = JsonContent.Create(new Order(text)),
        };
        request.Headers.Add("xi-api-key", key);
        try
        {
            using var response = await api.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                throw await ReadProblemAsync(response, cancellationToken);
            }

            var mp3 = await response.Content.ReadAsByteArrayAsync(cancellationToken);
            return mp3.Length > 0
                ? new Speech(mp3, CreditsOf(response, text))
                : throw new SpeechNotMadeException(SpeechProblem.NoAnswer, "There's no sound in the answer");
        }
        catch (HttpRequestException error)
        {
            throw new SpeechNotMadeException(SpeechProblem.NoAnswer, error.HttpRequestError.ToString());
        }
        catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            throw new SpeechNotMadeException(SpeechProblem.NoAnswer, "No answer in time");
        }
    }

    /// <summary>The first two are in the library of ElevenLabs, and in the owner's account. The others are in every account.</summary>
    private static string IdOf(Voice voice) => voice switch
    {
        Voice.Rima => "FJ2AKho02ERpPiChMTcY",
        Voice.Zilvinas => "hc7JKc1Rb4jqyNlwvRDW",
        Voice.Alice => "Xb7hH8MSUJpSbSDYk0k2",
        Voice.George => "JBFqnCBsd6RMkjVDRZzb",
        Voice.Jessica => "cgSgspJ2msm6clMCkdW9",
        Voice.Will => "bIHbv24MWmeRgasZH58o",
        _ => throw new ArgumentOutOfRangeException(nameof(voice), voice, "It has no id"),
    };

    private static int CreditsOf(HttpResponseMessage response, string text) =>
        response.Headers.TryGetValues("character-cost", out var values)
        && int.TryParse(values.First(), out var credits)
            ? credits
            : text.Length;

    private static async Task<SpeechNotMadeException> ReadProblemAsync(
        HttpResponseMessage response, CancellationToken cancellationToken)
    {
        // They say it under both names, and older answers only have the second.
        string? code = null;
        string? status = null;
        try
        {
            var answer = await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
            var detail = answer.GetProperty("detail");
            code = detail.TryGetProperty("code", out var first) ? first.GetString() : null;
            status = detail.TryGetProperty("status", out var second) ? second.GetString() : null;
        }
        catch (Exception error) when (error is JsonException or InvalidOperationException or KeyNotFoundException)
        {
            // Something in between answered, or it's a list of what's wrong with the order. The status says enough.
        }

        // Their list of codes isn't complete, so this goes by the words in them.
        var words = $"{code} {status}";
        var hasNoCredits = response.StatusCode is HttpStatusCode.PaymentRequired
            || words.Contains("quota", StringComparison.Ordinal)
            || words.Contains("credits", StringComparison.Ordinal);
        var problem = hasNoCredits ? SpeechProblem.NoCredits
            : response.StatusCode >= HttpStatusCode.InternalServerError ? SpeechProblem.NoAnswer
            : SpeechProblem.Refused;
        return new SpeechNotMadeException(problem, $"{(int)response.StatusCode} {code ?? status}".TrimEnd());
    }

    /// <summary>The same as tools/voice.js sends, so that new recordings fit the earlier ones.</summary>
    private sealed record Order([property: JsonPropertyName("text")] string Text)
    {
        [JsonPropertyName("model_id")]
        public string Model { get; } = "eleven_v4";

        [JsonPropertyName("language_code")]
        public string Language { get; } = "lt";
    }
}
