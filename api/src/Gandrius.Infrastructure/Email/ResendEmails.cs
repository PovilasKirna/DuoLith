using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Application.Accounts;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Gandrius.Infrastructure.Email;

/// <summary>Sends emails with Resend. See https://resend.com/docs/api-reference/emails/send-email.</summary>
internal sealed partial class ResendEmails(
    HttpClient resend, IConfiguration configuration, ILogger<ResendEmails> logger) : IEmailSender
{
    /// <summary>Of a key that can only send.</summary>
    public const string Key = "RESEND_API_KEY";

    private const string From = "Gandrius <gandrius@povilaskirna.com>";
    private const int MaxAttempts = 3;

    private static readonly TimeSpan Pause = TimeSpan.FromMilliseconds(500);

    public bool CanSend => !string.IsNullOrEmpty(configuration[Key]);

    /// <summary>Someone is waiting for it, so it doesn't try for long.</summary>
    public static void Configure(HttpClient client)
    {
        client.BaseAddress = new Uri("https://api.resend.com/");
        client.Timeout = TimeSpan.FromSeconds(5);

        // Resend refuses requests without a name.
        client.DefaultRequestHeaders.UserAgent.Add(new ProductInfoHeaderValue("Gandrius", "1.0"));
    }

    public async Task<bool> SendAsync(
        EmailAddress address,
        string template,
        IReadOnlyDictionary<string, string> values,
        CancellationToken cancellationToken)
    {
        var content = EmailTemplate.Load(template).Fill(values);
        var email = new { from = From, to = new[] { address.Value }, content.Subject, content.Html, content.Text };

        // With the same id, Resend sends it only once, also when its answer to an earlier attempt got lost.
        var id = Guid.NewGuid().ToString();
        for (var attempt = 1; ; attempt++)
        {
            var problem = await TryAsync(email, id, cancellationToken);
            if (problem is null)
            {
                return true;
            }

            if (!problem.CanPass || attempt == MaxAttempts)
            {
                LogNotSent(template, attempt, problem.Reason);
                return false;
            }

            await Task.Delay(Pause * attempt, cancellationToken);
        }
    }

    private async Task<Problem?> TryAsync(object email, string id, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "emails") { Content = JsonContent.Create(email) };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", configuration[Key]);
        request.Headers.Add("Idempotency-Key", id);
        try
        {
            using var response = await resend.SendAsync(request, cancellationToken);
            return response.IsSuccessStatusCode
                ? null
                : await ReadProblemAsync(response, cancellationToken);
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

    /// <summary>Only the name of the error. The message can have the address in it, which doesn't belong in the log.</summary>
    private static async Task<Problem> ReadProblemAsync(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        string? name = null;
        try
        {
            var answer = await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
            name = answer.ValueKind == JsonValueKind.Object && answer.TryGetProperty("name", out var value)
                && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
        }
        catch (JsonException)
        {
            // Something in between answered, and the status says enough.
        }

        var canPass = response.StatusCode switch
        {
            // All emails of the day or month being used up takes more than a moment.
            HttpStatusCode.TooManyRequests => name is not ("daily_quota_exceeded" or "monthly_quota_exceeded"),

            // An earlier attempt got no answer, and Resend is still busy with it.
            HttpStatusCode.Conflict => name is "concurrent_idempotent_requests",
            var status => (int)status >= 500,
        };
        return new Problem($"{(int)response.StatusCode} {name}", canPass);
    }

    [LoggerMessage(LogLevel.Error, "The email {Template} wasn't sent after {Attempts} attempts: {Reason}")]
    private partial void LogNotSent(string template, int attempts, string reason);

    /// <param name="CanPass">Whether trying again in a moment can help.</param>
    private sealed record Problem(string Reason, bool CanPass);
}
