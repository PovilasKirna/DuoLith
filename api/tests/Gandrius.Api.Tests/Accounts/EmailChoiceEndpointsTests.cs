using System.Buffers.Text;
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

        Assert.Equal(HttpStatusCode.OK, await SaveAsync(browser, url, streak: true, "Europe/Vilnius"));
        Assert.Equal(
            """{"address":"ona@example.com","streakReminder":true,"weeklySummary":false,"beenAway":false,"timeZone":"Europe/Vilnius"}""",
            await browser.GetStringAsync(url));

        Assert.Equal(HttpStatusCode.OK, await SaveAsync(browser, url, streak: false, "Europe/Vilnius"));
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

        Assert.Equal(HttpStatusCode.OK, await SaveAsync(browser, url, streak: true, zone));
        var saved = await browser.GetFromJsonAsync<JsonElement>(url);
        Assert.True(saved.GetProperty("streakReminder").GetBoolean());
        Assert.Null(saved.GetProperty("timeZone").GetString());
    }

    [PostgresFact]
    public async Task TheTimeZoneMovesWithSomeoneWhoHasAnEmailOn()
    {
        using var api = FakeGoogle.AddTo(released.Api);
        using var ona = NewBrowser(api);
        using var stranger = NewBrowser(api);
        var url = await SignInAsync(ona);
        await SignInAsync(stranger);

        await MoveAsync(ona, "Asia/Tokyo");
        Assert.Equal(AllOff, await ona.GetStringAsync(url));

        await SaveAsync(ona, url, streak: true, "Europe/Vilnius");
        await MoveAsync(stranger, "Asia/Tokyo");
        await MoveAsync(ona, "Not/AZone");
        Assert.Equal("Europe/Vilnius", await ReadZoneAsync());
        await MoveAsync(ona, "Asia/Tokyo");
        Assert.Equal("Asia/Tokyo", await ReadZoneAsync());

        async Task MoveAsync(HttpClient browser, string zone)
        {
            using var response = await browser.PutAsJsonAsync(
                url.Replace("emails", "emails/time-zone", StringComparison.Ordinal), new { timeZone = zone });
            Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        }

        async Task<string?> ReadZoneAsync() =>
            (await ona.GetFromJsonAsync<JsonElement>(url)).GetProperty("timeZone").GetString();
    }

    [PostgresFact]
    public async Task ALinkFromAnEmailSwitchesOneOffWithoutSigningIn()
    {
        using var api = FakeGoogle.AddTo(released.Api);
        using var ona = NewBrowser(api);
        var url = await SignInAsync(ona);
        await SaveAsync(ona, url, streak: true, "Europe/Vilnius");
        var key = Base64Url.EncodeToString(await released.Database.QueryAsync<byte[]>(
            "SELECT off_key FROM accounts.email_choices ORDER BY streak_reminder_since DESC NULLS LAST LIMIT 1"));

        // Opening the link changes nothing.
        using var mail = NewBrowser(api);
        using var opened = await mail.GetAsync($"/api/emails/off/{key}/streak");
        Assert.Equal(HttpStatusCode.Redirect, opened.StatusCode);
        Assert.Equal($"/emails/off/{key}/streak", opened.Headers.Location!.OriginalString);
        Assert.NotEqual(AllOff, await ona.GetStringAsync(url));

        // As a mail service sends it: a form, and no Origin.
        using var form = new FormUrlEncodedContent([new("List-Unsubscribe", "One-Click")]);
        using var off = await mail.PostAsync($"/api/emails/off/{key}/streak", form);
        Assert.Equal(HttpStatusCode.OK, off.StatusCode);
        Assert.Equal("", await off.Content.ReadAsStringAsync());
        Assert.Equal(AllOff, await ona.GetStringAsync(url));
    }

    [PostgresTheory]
    [InlineData("AAAA/streak", HttpStatusCode.OK)]
    [InlineData("not a key!/all", HttpStatusCode.OK)]
    [InlineData("AAAA/something", HttpStatusCode.NotFound)]
    public async Task AWrongLinkSaysNothingAboutTheKey(string link, HttpStatusCode expected)
    {
        using var browser = released.Api.CreateClient();
        using var response = await browser.PostAsync($"/api/emails/off/{link}", content: null);
        Assert.Equal(expected, response.StatusCode);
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
        using var response = await browser.PatchAsJsonAsync(url, new { streakReminder = streak, timeZone = zone });
        if (response.IsSuccessStatusCode)
        {
            // It says how things are now.
            Assert.Equal(await browser.GetStringAsync(url), await response.Content.ReadAsStringAsync());
        }

        return response.StatusCode;
    }
}
