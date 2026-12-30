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
