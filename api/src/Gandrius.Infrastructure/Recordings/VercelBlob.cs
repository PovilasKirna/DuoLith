using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Application.Recordings;
using Microsoft.Extensions.Configuration;

namespace Gandrius.Infrastructure.Recordings;

/// <summary>
/// Keeps the sounds in Vercel Blob. Vercel has a package for JavaScript but none for C#, so this sends what `put` and
/// `list` in @vercel/blob 3.0.1 send, apart from what's only for their log.
/// </summary>
internal sealed class VercelBlob(HttpClient blob, IConfiguration configuration) : IRecordingFiles
{
    /// <summary>Vercel adds it to the settings of a project that has a store.</summary>
    public const string Key = "BLOB_READ_WRITE_TOKEN";

    private const string Folder = "recordings/";
    private const string Extension = ".mp3";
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
        var (_, problem) = await SendAsync(
            () =>
            {
                var request = new HttpRequestMessage(HttpMethod.Put, $"?pathname={Folder}{file.Hash}{Extension}")
                {
                    Content = new ReadOnlyMemoryContent(file.Content),
                };
                request.Headers.Add("x-vercel-blob-access", "public");
                request.Headers.Add("x-content-type", "audio/mpeg");
                request.Headers.Add("x-add-random-suffix", "0");

                // The same name is always the same sound. So it can stay in every cache, and saving it twice does no harm.
                request.Headers.Add("x-allow-overwrite", "1");
                request.Headers.Add("x-cache-control-max-age", $"{YearInSeconds}");
                return request;
            },
            _ => Task.FromResult(true),
            cancellationToken);
        if (problem is not null)
        {
            throw new RecordingNotSavedException(file.Hash, problem);
        }
    }

    public async Task<IReadOnlySet<string>> ListAsync(CancellationToken cancellationToken)
    {
        HashSet<string> hashes = [];
        string? cursor = null;
        do
        {
            // The first page has no cursor. An empty one is refused.
            var address = $"?limit=1000&prefix={Folder}"
                + (cursor is null ? "" : $"&cursor={Uri.EscapeDataString(cursor)}");
            var (page, problem) = await SendAsync(
                () => new HttpRequestMessage(HttpMethod.Get, address),
                content => content.ReadFromJsonAsync<Page>(cancellationToken),
                cancellationToken);
            if (page?.Blobs is null)
            {
                throw new RecordingsNotListedException(problem ?? "It sent something else");
            }

            hashes.UnionWith(page.Blobs.Select(file => Path.GetFileNameWithoutExtension(file.Pathname)));
            cursor = page.HasMore ? page.Cursor : null;
        }
        while (cursor is not null);

        return hashes;
    }

    /// <returns>The answer, or what went wrong. A problem that can pass is tried again first.</returns>
    private async Task<(T? Answer, string? Problem)> SendAsync<T>(
        Func<HttpRequestMessage> write, Func<HttpContent, Task<T>> read, CancellationToken cancellationToken)
    {
        var key = configuration[Key];
        if (string.IsNullOrEmpty(key))
        {
            return (default, $"{Key} isn't set");
        }

        for (var attempt = 1; ; attempt++)
        {
            using var request = write();
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
            request.Headers.Add("x-api-version", "13");
            request.Headers.Add("x-vercel-blob-store-id", StoreOf(key));
            var (answer, problem) = await TryAsync(request, read, cancellationToken);
            if (problem is null)
            {
                return (answer, null);
            }

            if (!problem.CanPass || attempt == MaxAttempts)
            {
                return (default, problem.Reason);
            }

            await Task.Delay(Pause * attempt, cancellationToken);
        }
    }

    private async Task<(T? Answer, Problem? Problem)> TryAsync<T>(
        HttpRequestMessage request, Func<HttpContent, Task<T>> read, CancellationToken cancellationToken)
    {
        try
        {
            using var response = await blob.SendAsync(request, cancellationToken);
            return response.IsSuccessStatusCode
                ? (await read(response.Content), null)
                : (default, await ReadProblemAsync(response, cancellationToken));
        }
        catch (HttpRequestException error)
        {
            return (default, new Problem(error.HttpRequestError.ToString(), CanPass: true));
        }
        catch (JsonException)
        {
            return (default, new Problem("Not the expected answer", CanPass: false));
        }
        catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return (default, new Problem("No answer in time", CanPass: true));
        }
    }

    /// <summary>A key is vercel_blob_rw_, the id of the store, and then the secret part.</summary>
    private static string StoreOf(string key) => key.Split('_') is [_, _, _, var store, ..] ? store : "";

    private static async Task<Problem> ReadProblemAsync(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        ErrorDetails? error = null;
        try
        {
            error = (await response.Content.ReadFromJsonAsync<ErrorAnswer>(cancellationToken))?.Error;
        }
        catch (JsonException)
        {
            // Something in between answered, and the status says enough.
        }

        // Vercel's package tries an unknown error again too, whatever its status is.
        var canPass = error?.Code == "unknown_error"
            || response.StatusCode is HttpStatusCode.TooManyRequests or >= HttpStatusCode.InternalServerError;
        return new Problem($"{(int)response.StatusCode} {error?.Code} {error?.Message}".TrimEnd(), canPass);
    }

    /// <param name="CanPass">Whether trying again in a moment can help.</param>
    private sealed record Problem(string Reason, bool CanPass);

    /// <param name="Cursor">Where the next page begins.</param>
    private sealed record Page(IReadOnlyList<StoredFile>? Blobs, string? Cursor, bool HasMore);

    private sealed record StoredFile(string Pathname);

    private sealed record ErrorAnswer(ErrorDetails? Error);

    /// <param name="Code">Such as "store_suspended", when a limit of the free plan is used up.</param>
    /// <param name="Message">What was wrong with the request, in words.</param>
    private sealed record ErrorDetails(string? Code, string? Message);
}
