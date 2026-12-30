using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Application.Recordings;
using Microsoft.Extensions.Configuration;

namespace Gandrius.Infrastructure.Recordings;

/// <summary>
/// Keeps the sounds in Vercel Blob. Vercel has a package for JavaScript but none for C#, so this sends what `put` in
/// @vercel/blob 3.0.1 sends, apart from what's only for their log.
/// </summary>
internal sealed class VercelBlob(HttpClient blob, IConfiguration configuration) : IRecordingFiles
{
    /// <summary>Vercel adds it to the settings of a project that has a store.</summary>
    public const string Key = "BLOB_READ_WRITE_TOKEN";

    private const int MaxAttempts = 3;
    private const int YearInSeconds = 31_536_000;

    private static readonly TimeSpan Pause = TimeSpan.FromMilliseconds(500);

    public bool CanSave => !string.IsNullOrEmpty(configuration[Key]);

    public static void Configure(HttpClient client)
    {
        client.BaseAddress = new Uri("https://vercel.com/api/blob/");
        client.Timeout = TimeSpan.FromSeconds(15);
    }

    public async Task SaveAsync(RecordingFile file, CancellationToken cancellationToken)
    {
        var key = configuration[Key];
        if (string.IsNullOrEmpty(key))
        {
            throw new RecordingNotSavedException(file.Hash, $"{Key} isn't set");
        }

        for (var attempt = 1; ; attempt++)
        {
            var problem = await TryAsync(file, key, cancellationToken);
            if (problem is null)
            {
                return;
            }

            if (!problem.CanPass || attempt == MaxAttempts)
            {
                throw new RecordingNotSavedException(file.Hash, problem.Reason);
            }

            await Task.Delay(Pause * attempt, cancellationToken);
        }
    }

    /// <returns>Null when it's saved.</returns>
    private async Task<Problem?> TryAsync(RecordingFile file, string key, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Put, $"?pathname=recordings/{file.Hash}.mp3")
        {
            Content = new ReadOnlyMemoryContent(file.Content),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
        request.Headers.Add("x-api-version", "13");
        request.Headers.Add("x-vercel-blob-store-id", StoreOf(key));
        request.Headers.Add("x-vercel-blob-access", "public");
        request.Headers.Add("x-content-type", "audio/mpeg");
        request.Headers.Add("x-add-random-suffix", "0");

        // The same name is always the same sound. So it can stay in every cache, and saving it twice does no harm.
        request.Headers.Add("x-allow-overwrite", "1");
        request.Headers.Add("x-cache-control-max-age", $"{YearInSeconds}");
        try
        {
            using var response = await blob.SendAsync(request, cancellationToken);
            return response.IsSuccessStatusCode ? null : await ReadProblemAsync(response, cancellationToken);
        }
        catch (HttpRequestException error)
        {
            return new Problem(error.HttpRequestError.ToString(), CanPass: true);
        }
        catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return new Problem("No answer in time", CanPass: true);
        }
    }

    /// <summary>A key is vercel_blob_rw_, the id of the store, and then the secret part.</summary>
    private static string StoreOf(string key) => key.Split('_') is [_, _, _, var store, ..] ? store : "";

    private static async Task<Problem> ReadProblemAsync(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        string? code = null;
        try
        {
            var answer = await response.Content.ReadFromJsonAsync<ErrorAnswer>(cancellationToken);
            code = answer?.Error?.Code;
        }
        catch (JsonException)
        {
            // Something in between answered, and the status says enough.
        }

        // Vercel's package tries an unknown error again too, whatever its status is.
        var canPass = code == "unknown_error"
            || response.StatusCode is HttpStatusCode.TooManyRequests or >= HttpStatusCode.InternalServerError;
        return new Problem($"{(int)response.StatusCode} {code}".TrimEnd(), canPass);
    }

    /// <param name="CanPass">Whether trying again in a moment can help.</param>
    private sealed record Problem(string Reason, bool CanPass);

    private sealed record ErrorAnswer(ErrorDetails? Error);

    /// <param name="Code">Such as "store_suspended", when a limit of the free plan is used up.</param>
    private sealed record ErrorDetails(string? Code);
}
