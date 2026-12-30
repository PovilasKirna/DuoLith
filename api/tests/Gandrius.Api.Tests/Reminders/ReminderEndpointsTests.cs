using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Tests.Accounts;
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
    public async Task ARunCountsThePeopleWithAnAccount()
    {
        using var withSecret = WithSecret(released.Api, Secret);
        using var api = FakeGoogle.AddTo(withSecret);
        Assert.Equal(0, await CountAsync(api));

        using var browser = api.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false,
        });
        await FakeGoogle.SignInAsync(browser, FakeGoogle.NewPerson());
        Assert.Equal(1, await CountAsync(api));

        var account = await browser.GetFromJsonAsync<JsonElement>("/api/account");
        using var deleted = await browser.DeleteAsync($"/api/account?learner={account.GetProperty("learner").GetString()}");
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        Assert.Equal(0, await CountAsync(api));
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

    private static async Task<int> CountAsync(WebApplicationFactory<Program> api)
    {
        using var response = await RunAsync(api, $"Bearer {Secret}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("people").GetInt32();
    }
}
