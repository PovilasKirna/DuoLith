using System.Net;
using Gandrius.Api.Tests.Course;
using Gandrius.Tests.Support;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Gandrius.Api.Tests.Reminders;

public sealed class ReminderEndpointsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>
{
    private const string Secret = "only-vercel-knows";

    [PostgresTheory]
    [InlineData(Secret, null)]
    [InlineData(Secret, "Bearer something-else")]
    [InlineData(Secret, Secret)]
    [InlineData("", "Bearer ")]
    [InlineData(null, "Bearer ")]
    public async Task NobodyElseCanStartARun(string? secret, string? authorization)
    {
        using var api = WithSecret(released.Api, secret);
        using var response = await RunAsync(api, authorization);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [PostgresFact]
    public async Task ARunSaysHowManyWereSent()
    {
        using var api = WithSecret(released.Api, Secret);
        using var response = await RunAsync(api, $"Bearer {Secret}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("""{"sent":0}""", await response.Content.ReadAsStringAsync());
    }

    [PostgresTheory]
    [InlineData("StreakEnds/button", HttpStatusCode.NoContent)]
    [InlineData("Welcome/footer", HttpStatusCode.NoContent)]
    [InlineData("StreakEnds/something", HttpStatusCode.NotFound)]
    [InlineData("Something/button", HttpStatusCode.NotFound)]
    public async Task OnlyLinksFromOurEmailsAreCounted(string link, HttpStatusCode expected)
    {
        const string Count = "SELECT coalesce(sum(times), 0)::int FROM accounts.email_counts";
        var before = await released.Database.QueryAsync<int>(Count);
        using var browser = released.Api.CreateClient();
        using var response = await browser.PostAsync($"/api/emails/opened/{link}", content: null);

        Assert.Equal(expected, response.StatusCode);
        var isCounted = expected is HttpStatusCode.NoContent;
        Assert.Equal(before + (isCounted ? 1 : 0), await released.Database.QueryAsync<int>(Count));
    }

    private static WebApplicationFactory<Program> WithSecret(WebApplicationFactory<Program> api, string? secret) =>
        api.WithWebHostBuilder(host => host.UseSetting("CRON_SECRET", secret));

    private static async Task<HttpResponseMessage> RunAsync(WebApplicationFactory<Program> api, string? authorization)
    {
        using var vercel = api.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/emails/send");
        if (authorization is not null)
        {
            request.Headers.TryAddWithoutValidation("Authorization", authorization);
        }

        return await vercel.SendAsync(request);
    }
}
