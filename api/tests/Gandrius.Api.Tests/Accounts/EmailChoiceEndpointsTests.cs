using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Tests.Course;
using Gandrius.Tests.Support;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Gandrius.Api.Tests.Accounts;

public sealed class EmailChoiceEndpointsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>
{
    private const string AllOff =
        """{"address":"ona@example.com","streakReminder":false,"weeklySummary":false,"beenAway":false,"timeZone":null}""";

    [PostgresFact]
    public async Task TheOwnerSwitchesEmailsOnAndOff()
    {
        using var api = FakeGoogle.AddTo(released.Api);
        using var browser = NewBrowser(api);
        var url = await SignInAsync(browser);
        Assert.Equal(AllOff, await browser.GetStringAsync(url));

        Assert.Equal(HttpStatusCode.NoContent, await SaveAsync(browser, url, streak: true, "Europe/Vilnius"));
        Assert.Equal(
            """{"address":"ona@example.com","streakReminder":true,"weeklySummary":false,"beenAway":false,"timeZone":"Europe/Vilnius"}""",
            await browser.GetStringAsync(url));

        Assert.Equal(HttpStatusCode.NoContent, await SaveAsync(browser, url, streak: false, "Europe/Vilnius"));
        Assert.Equal(AllOff, await browser.GetStringAsync(url));
    }

    [PostgresTheory]
    [InlineData("Europe/Kaunas")]
    [InlineData("../../etc/passwd")]
    [InlineData("Europe/Vilnius\0")]
    [InlineData("")]
    [InlineData(null)]
    public async Task AnUnknownTimeZoneIsNotKept(string? zone)
    {
        using var api = FakeGoogle.AddTo(released.Api);
        using var browser = NewBrowser(api);
        var url = await SignInAsync(browser);

        Assert.Equal(HttpStatusCode.NoContent, await SaveAsync(browser, url, streak: true, zone));
        var saved = await browser.GetFromJsonAsync<JsonElement>(url);
        Assert.True(saved.GetProperty("streakReminder").GetBoolean());
        Assert.Null(saved.GetProperty("timeZone").GetString());
    }

    [PostgresFact]
    public async Task NobodyElseSeesOrChangesThem()
    {
        using var api = FakeGoogle.AddTo(released.Api);
        using var ona = NewBrowser(api);
        using var stranger = NewBrowser(api);
        var url = await SignInAsync(ona);

        // Without an account, and then with another one.
        await AssertRefusedAsync(HttpStatusCode.Unauthorized);
        await SignInAsync(stranger);
        await AssertRefusedAsync(HttpStatusCode.Conflict);
        Assert.Equal(AllOff, await ona.GetStringAsync(url));

        async Task AssertRefusedAsync(HttpStatusCode expected)
        {
            using var read = await stranger.GetAsync(url);
            Assert.Equal(expected, read.StatusCode);
            Assert.Equal(expected, await SaveAsync(stranger, url, streak: true, "Europe/Vilnius"));
        }
    }

    private static HttpClient NewBrowser(WebApplicationFactory<Program> api) =>
        api.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false,
        });

    /// <returns>Where this account's choices are.</returns>
    private static async Task<string> SignInAsync(HttpClient browser)
    {
        await FakeGoogle.SignInAsync(browser, FakeGoogle.NewPerson());
        var account = await browser.GetFromJsonAsync<JsonElement>("/api/account");
        return $"/api/account/emails?learner={account.GetProperty("learner").GetString()}";
    }

    private static async Task<HttpStatusCode> SaveAsync(HttpClient browser, string url, bool streak, string? zone)
    {
        using var response = await browser.PutAsJsonAsync(
            url, new { streakReminder = streak, weeklySummary = false, beenAway = false, timeZone = zone });
        return response.StatusCode;
    }
}
