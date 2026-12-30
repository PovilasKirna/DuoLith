using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Gandrius.Application.Accounts;
using Gandrius.Application.Reminders;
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

    private static readonly JsonSerializerOptions Json =
        new(JsonSerializerDefaults.Web) { DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull };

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

    public async Task<EmailAnswer> SendAsync(
        EmailAddress address,
        string template,
        IReadOnlyDictionary<string, string> values,
        string? unsubscribe,
        CancellationToken cancellationToken)
    {
        var content = EmailTemplate.Load(template).Fill(values);
        var email = new
        {
            from = From,
            to = new[] { address.Value },
            content.Subject,
            content.Html,
            content.Text,
            headers = unsubscribe is null ? null : new Dictionary<string, string>
            {
                ["List-Unsubscribe"] = $"<{unsubscribe}>",
                ["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click",
            },
        };

        // With the same id, Resend sends it only once, also when its answer to an earlier attempt got lost.
        var id = Guid.NewGuid().ToString();
        var mayBeSent = false;
        for (var attempt = 1; ; attempt++)
        {
            var (answer, problem) = await TryAsync(email, id, cancellationToken);
            if (problem is null)
            {
                return answer;
            }

            // A clear no to a later attempt says nothing about an earlier one without an answer.
            mayBeSent |= answer.Outcome is EmailOutcome.Unknown;

            if (!problem.CanPass || attempt == MaxAttempts)
            {
                LogNotSent(template, attempt, problem.Reason);
                return mayBeSent ? answer with { Outcome = EmailOutcome.Unknown } : answer;
            }

            await Task.Delay(Pause * attempt, cancellationToken);
        }
    }

    /// <returns>No problem when it's sent.</returns>
    private async Task<(EmailAnswer Answer, Problem? Problem)> TryAsync(object email, string id, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "emails") { Content = JsonContent.Create(email, options: Json) };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", configuration[Key]);
        request.Headers.Add("Idempotency-Key", id);
        try
        {
            using var response = await resend.SendAsync(request, cancellationToken);
            var problem = response.IsSuccessStatusCode ? null : await ReadProblemAsync(response, cancellationToken);
            var answer = new EmailAnswer(
                problem?.Outcome ?? EmailOutcome.Sent,
                ReadCount(response, "x-resend-daily-quota"),
                ReadCount(response, "x-resend-monthly-quota"));
            return (answer, problem);
        }
        catch (HttpRequestException error)
        {
            return NoAnswer(error.HttpRequestError.ToString());
        }
        catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return NoAnswer("No answer in time");
        }

        static (EmailAnswer, Problem) NoAnswer(string reason) =>
            (new EmailAnswer(EmailOutcome.Unknown), new Problem(reason, EmailOutcome.Unknown, CanPass: true));
    }

    /// <summary>How many emails were used, not how many are left. Resend doesn't always say.</summary>
    private static int? ReadCount(HttpResponseMessage response, string header) =>
        response.Headers.TryGetValues(header, out var values)
        && int.TryParse(values.First(), CultureInfo.InvariantCulture, out var count) ? count : null;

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

        var (outcome, canPass) = response.StatusCode switch
        {
            // That takes more than a moment.
            HttpStatusCode.TooManyRequests when name is "daily_quota_exceeded" or "monthly_quota_exceeded" =>
                (EmailOutcome.NoneLeft, false),
            HttpStatusCode.TooManyRequests => (EmailOutcome.Refused, true),

            // An earlier attempt got no answer, and Resend is still busy with it.
            HttpStatusCode.Conflict when name is "concurrent_idempotent_requests" => (EmailOutcome.Unknown, true),

            // Something broke on their side, maybe after the email went out.
            >= HttpStatusCode.InternalServerError => (EmailOutcome.Unknown, true),
            _ => (EmailOutcome.Refused, false),
        };
        return new Problem($"{(int)response.StatusCode} {name}", outcome, canPass);
    }

    [LoggerMessage(LogLevel.Error, "The email {Template} wasn't sent after {Attempts} attempts: {Reason}")]
    private partial void LogNotSent(string template, int attempts, string reason);

    /// <param name="CanPass">Whether trying again in a moment can help.</param>
    private sealed record Problem(string Reason, EmailOutcome Outcome, bool CanPass);
}
