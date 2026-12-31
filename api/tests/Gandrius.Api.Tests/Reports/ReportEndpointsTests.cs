using System.Net;
using System.Text;
using Gandrius.Api.Reports;
using Gandrius.Api.Tests.Course;
using Gandrius.Tests.Support;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Gandrius.Api.Tests.Reports;

public sealed class ReportEndpointsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>
{
    private const string Good =
        """{ "id": "ID", "lineId": "w-kate", "exercise": "typing", "problem": "Lithuanian", "courseVersion": 1, "answerId": "7d1f8a52-4a0c-4c0e-9a55-0b5f4b8f7c11" }""";

    [PostgresFact]
    public async Task ItIsSavedOnceAndNotWhoSentIt()
    {
        using var api = released.StartAnother();
        var report = New(Good);

        using var first = await SendAsync(api, report);
        using var again = await SendAsync(api, report);

        Assert.Equal(HttpStatusCode.NoContent, first.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, again.StatusCode);
        Assert.False(first.Headers.Contains("Set-Cookie"));
        Assert.Equal(
            "w-kate typing Lithuanian 1 7d1f8a52-4a0c-4c0e-9a55-0b5f4b8f7c11",
            await released.Database.QueryAsync<string>(
                $"SELECT concat_ws(' ', item_id, exercise, problem, course_version, answer_id) FROM progress.reports WHERE id = '{IdOf(report)}'"));
    }

    [PostgresTheory]
    [InlineData("w-kate", "w-gone")]
    [InlineData("\"courseVersion\": 1", "\"courseVersion\": 2")]
    [InlineData("typing", "Not a name")]
    [InlineData("\"Lithuanian\"", "\"Something\"")]
    [InlineData("\"Lithuanian\"", "9")]
    [InlineData("\"ID\"", "\"00000000-0000-0000-0000-000000000000\"")]
    public async Task OneThatMakesNoSenseIsRefused(string good, string bad)
    {
        using var api = released.StartAnother();
        using var response = await SendAsync(api, New(Good.Replace(good, bad, StringComparison.Ordinal)));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [PostgresFact]
    public async Task OneAddressCannotSendThemWithoutEnd()
    {
        using var api = released.StartAnother();
        for (var i = 0; i < ReportLimit.PerHour; i++)
        {
            using var response = await SendAsync(api, New(Good));
            Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        }

        using var tooMany = await SendAsync(api, New(Good));
        Assert.Equal(HttpStatusCode.TooManyRequests, tooMany.StatusCode);
    }

    [PostgresFact]
    public async Task AnotherSiteCannotSendOne()
    {
        using var api = released.StartAnother();
        using var response = await SendAsync(api, New(Good), from: "cross-site");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    private static string New(string report) => report.Replace("ID", Guid.NewGuid().ToString(), StringComparison.Ordinal);

    private static string IdOf(string report) => report.Split('"')[3];

    private static async Task<HttpResponseMessage> SendAsync(
        WebApplicationFactory<Program> api, string report, string from = "same-origin")
    {
        using var browser = api.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/reports")
        {
            Content = new StringContent(report, Encoding.UTF8, "application/json"),
        };
        request.Headers.Add("Sec-Fetch-Site", from);
        return await browser.SendAsync(request);
    }
}
