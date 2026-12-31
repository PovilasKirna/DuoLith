using System.Buffers.Text;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Gandrius.Api.Progress;
using Gandrius.Api.Tests.Course;
using Gandrius.Tests.Support;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Api.Tests.Progress;

public sealed class ProgressEndpointsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>
{
    private const string Answer =
        """{ "kind": "answer", "id": "ID", "itemId": "w-kate", "isRight": false, "isPractice": false, "isRepeat": false, "at": "2026-12-29T22:40:00Z" }""";

    private const string TypedAnswer =
        """{ "kind": "answer", "id": "ID", "itemId": "w-kate", "isRight": false, "isPractice": false, "isRepeat": false, "at": "2026-12-29T22:40:00Z", "exercise": "typing", "given": "katė 🐈", "lessonId": "raides-1" }""";

    private const string PlacementAnswer =
        """{ "kind": "placement", "id": "ID", "itemId": "p-aciu", "isRight": true, "at": "2026-12-29T22:20:00Z", "exercise": "sentence", "given": "ačiū mama" }""";

    private const string Lesson =
        """{ "kind": "lesson", "id": "ID", "lessonId": "raides-1", "isPractice": false, "mistakes": 0, "at": "2026-12-29T22:30:00Z", "day": "2026-12-30" }""";

    private const string HardLesson =
        """{ "kind": "lesson", "id": "ID", "lessonId": "labas-r", "isPractice": false, "mistakes": 0, "at": "2026-12-29T22:45:00Z", "day": "2026-12-30", "part": 1, "parts": 1, "isHard": true }""";

    private const string FirstLesson =
        """{ "kind": "lesson", "id": "ID", "lessonId": "seima-1", "isPractice": false, "mistakes": 1, "at": "2026-12-29T22:46:00Z", "day": "2026-12-30", "part": 1, "parts": 3 }""";

    private const string Known =
        """{ "kind": "known", "id": "ID", "itemId": "w-kate", "isKnown": true, "at": "2026-12-29T22:48:00Z" }""";

    private const string Settings =
        """{ "kind": "settings", "id": "ID", "at": "2026-12-29T22:50:00Z", "settings": { "dailyGoal": 30, "soundEffects": false, "haptics": true, "start": { "reason": "family", "level": 2 } } }""";

    private const string Import =
        """
        {
          "id": "ID",
          "progress": {
            "hearts": 5, "nextHeartAt": null, "lessonsDone": { "raides-1": 2 }, "xpByDay": { "2026-12-28": 15 },
            "items": { "w-kate": { "strength": 2, "dueAt": "2026-12-30T10:00:00Z" } },
            "settings": { "dailyGoal": 30, "soundEffects": true, "haptics": true, "start": null }
          }
        }
        """;

    // Every client is a browser with its own cookies.
    private readonly HttpClient _browser = NewBrowser(released.Api);

    [PostgresFact]
    public async Task SomeoneNewHasNoProgressAndIsNotCreated()
    {
        var before = await CountGuestsAsync();

        using var response = await _browser.GetAsync("/api/progress");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.False(response.Headers.Contains("Set-Cookie"));
        Assert.Equal(before, await CountGuestsAsync());
    }

    [PostgresFact]
    public async Task TheFirstEventsMakeAGuestWhoIsKnownFromThenOn()
    {
        using var response = await SendAsync(_browser, NewKey(), New(Lesson), New(Answer), New(HardLesson), New(FirstLesson), New(Known), New(Settings));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.NoStore);
        var cookie = Assert.Single(response.Headers.GetValues("Set-Cookie"));
        Assert.Matches("^__Host-learner=.+; expires=.+; path=/; secure; samesite=lax; httponly$", cookie);

        var progress = await response.Content.ReadAsStringAsync();
        AssertJson(
            """
            {
              "learner": "ID", "revision": 1, "hearts": 4, "nextHeartAt": "2026-12-29T23:10:00+00:00",
              "lessonsDone": { "raides-1": 1, "labas-r": 1 }, "partsDone": { "seima-1": 1 },
              "goldAt": { "labas-r": "2026-12-29T22:45:00+00:00" }, "xpByDay": { "2026-12-30": 50 },
              "items": {
                "w-kate": {
                  "strength": 0, "dueAt": "2026-12-29T22:40:00+00:00", "knownAt": "2026-12-29T22:48:00+00:00"
                }
              },
              "settings": {
                "dailyGoal": 30, "soundEffects": false, "haptics": true, "start": { "reason": "family", "level": 2 }
              }
            }
            """.Replace("ID", await ReadLearnerAsync(response), StringComparison.Ordinal),
            progress);
        using var later = await _browser.GetAsync("/api/progress");
        Assert.True(later.Headers.CacheControl?.NoStore);
        AssertJson(progress, await later.Content.ReadAsStringAsync());
        using var next = await SendAsync(_browser, null, New(Lesson));
        Assert.Equal(2, await ReadRevisionAsync(next));
    }

    [PostgresFact]
    public async Task WhatTheLearnerAnsweredIsSaved()
    {
        using var response = await SendAsync(_browser, NewKey(), New(PlacementAnswer), New(TypedAnswer));

        var learner = await ReadLearnerAsync(response);
        Assert.Equal("typing: katė 🐈", await ReadGivenAsync("answers"));
        Assert.Equal("sentence: ačiū mama", await ReadGivenAsync("placement_answers"));

        Task<string> ReadGivenAsync(string table) => released.Database.QueryAsync<string>(
            $"SELECT exercise || ': ' || given FROM progress.{table} WHERE learner_id = '{learner}'");
    }

    [PostgresFact]
    public async Task TheMistakesWithAWordAreOnlyForWhoMadeThem()
    {
        var other = NewBrowser(released.Api);
        using var sent = await SendAsync(_browser, NewKey(), New(TypedAnswer));
        using var sentByOther = await SendAsync(other, NewKey(), New(Lesson));

        using var mine = await _browser.GetAsync("/api/progress/mistakes/w-kate?courseVersion=1");
        using var theirs = await other.GetAsync("/api/progress/mistakes/w-kate?courseVersion=1");
        using var stranger = await NewBrowser(released.Api).GetAsync("/api/progress/mistakes/w-kate?courseVersion=1");
        using var unknown = await _browser.GetAsync("/api/progress/mistakes/w-gone?courseVersion=1");
        using var noVersion = await _browser.GetAsync("/api/progress/mistakes/w-kate?courseVersion=99");

        Assert.True(mine.Headers.CacheControl?.NoStore);
        AssertJson(
            """
            {
              "mistakes": [
                { "itemId": "w-kate", "exercise": "typing", "given": "katė 🐈", "at": "2026-12-29T22:40:00+00:00" }
              ]
            }
            """,
            await mine.Content.ReadAsStringAsync());
        AssertJson("""{ "mistakes": [] }""", await theirs.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.Unauthorized, stranger.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, noVersion.StatusCode);
    }

    [PostgresFact]
    public async Task TheMistakesWithACaseAreThoseOfItsDrills()
    {
        const string Genitive = """
            {
              "kind": "answer", "id": "ID", "at": "2026-12-29T22:40:00Z", "itemId": "d-cukraus", "isRight": false,
              "isPractice": false, "isRepeat": false, "exercise": "ending", "given": "ų"
            }
            """;
        using var sent = await SendAsync(_browser, NewKey(), New(TypedAnswer), New(Genitive));

        using var genitive = await _browser.GetAsync("/api/progress/mistakes/forms/genitive?courseVersion=1");
        using var dative = await _browser.GetAsync("/api/progress/mistakes/forms/dative?courseVersion=1");
        using var unknown = await _browser.GetAsync("/api/progress/mistakes/forms/ergative?courseVersion=1");

        AssertJson(
            """
            {
              "mistakes": [
                { "itemId": "d-cukraus", "exercise": "ending", "given": "ų", "at": "2026-12-29T22:40:00+00:00" }
              ]
            }
            """,
            await genitive.Content.ReadAsStringAsync());
        AssertJson("""{ "mistakes": [] }""", await dative.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
    }

    [PostgresFact]
    public async Task AFirstRequestThatIsRepeatedCountsOnce()
    {
        var (key, answer, guests) = (NewKey(), New(Answer), await CountGuestsAsync());

        using var first = await SendAsync(_browser, key, answer);
        using var again = await SendAsync(NewBrowser(released.Api), key, answer);

        Assert.Equal(1, await ReadRevisionAsync(again));
        Assert.Equal(guests + 1, await CountGuestsAsync());
    }

    [PostgresFact]
    public async Task TheKindOfAnEventCanComeLast()
    {
        const string kind = "\"kind\": \"lesson\"";
        var lesson = New(Lesson)
            .Replace($"{kind}, ", "", StringComparison.Ordinal)
            .Replace(" }", $", {kind} }}", StringComparison.Ordinal);

        using var response = await SendAsync(_browser, NewKey(), lesson);

        Assert.Equal(1, await ReadRevisionAsync(response));
    }

    [PostgresFact]
    public async Task TheKeyBringsBackAGuestWhoseCookieIsGone()
    {
        var key = NewKey();
        using var first = await SendAsync(_browser, key, New(Lesson));
        var withoutCookie = NewBrowser(released.Api);

        using var refused = await SendAsync(withoutCookie, null);
        using var back = await SendAsync(withoutCookie, key);

        Assert.Equal(HttpStatusCode.Unauthorized, refused.StatusCode);
        Assert.Equal(1, await ReadRevisionAsync(back));
        using var known = await SendAsync(withoutCookie, null);
        Assert.Equal(HttpStatusCode.OK, known.StatusCode);
    }

    [PostgresFact]
    public async Task TheCookieStillWorksAfterARestart()
    {
        using var first = await SendAsync(_browser, NewKey(), New(Lesson));
        await using var restarted = released.StartAnother();

        using var response = await GetWithCookieAsync(NewBrowser(restarted), CookieOf(first));

        Assert.Equal(1, await ReadRevisionAsync(response));
    }

    [PostgresFact]
    public async Task ACookieThatWasChangedIsNobodys()
    {
        using var first = await SendAsync(_browser, NewKey(), New(Lesson));
        var cookie = CookieOf(first);

        using var response = await GetWithCookieAsync(
            NewBrowser(released.Api), cookie[..^5] + (cookie[^5] == 'A' ? 'B' : 'A') + cookie[^4..]);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    [PostgresFact]
    public async Task ANewStampEndsTheCookie()
    {
        var key = NewKey();
        using var first = await SendAsync(_browser, key, New(Lesson));
        await released.Database.ExecuteAsync(
            $"UPDATE progress.learners SET stamp = gen_random_uuid() WHERE id = '{await ReadLearnerAsync(first)}'");

        using var progress = await _browser.GetAsync("/api/progress");
        using var refused = await SendAsync(_browser, null, New(Lesson));
        using var back = await SendAsync(_browser, key);
        using var known = await _browser.GetAsync("/api/progress");

        Assert.Equal(HttpStatusCode.NoContent, progress.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, refused.StatusCode);
        Assert.Equal(1, await ReadRevisionAsync(back));
        Assert.Equal(1, await ReadRevisionAsync(known));
    }

    [PostgresFact]
    public async Task NothingIsSavedForAnotherLearnerThanTheSenderMeans()
    {
        using var other = await SendAsync(NewBrowser(released.Api), NewKey());
        using var first = await SendAsync(_browser, NewKey());
        var (someoneElse, learner) = (await ReadLearnerAsync(other), await ReadLearnerAsync(first));

        using var events = await PostAsync(_browser, For(someoneElse, NoKey(New(Lesson))));
        using var import = await PostAsync(_browser, For(someoneElse, New(Import)), "import");
        using var before = await _browser.GetAsync("/api/progress");
        using var ownImport = await PostAsync(_browser, For(learner, New(Import)), "import");
        using var ownEvents = await PostAsync(_browser, For(learner, NoKey(New(Lesson))));

        Assert.Equal(HttpStatusCode.Conflict, events.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, import.StatusCode);
        Assert.Equal(0, await ReadRevisionAsync(before));
        Assert.Equal(1, await ReadRevisionAsync(ownImport));
        Assert.Equal(2, await ReadRevisionAsync(ownEvents));

        static string For(string learner, string body) => $$"""{ "learner": "{{learner}}", {{body.Trim()[1..]}}""";
    }

    [PostgresFact]
    public async Task AnOldCookieIsRenewedButNotByTheCourse()
    {
        using var first = await SendAsync(_browser, NewKey());
        await using var later = released.Api.WithWebHostBuilder(host => host.ConfigureServices(services =>
            services.AddSingleton<TimeProvider>(new LaterClock(TimeSpan.FromDays(250)))));

        using var progress = await GetWithCookieAsync(NewBrowser(later), CookieOf(first));
        using var course = await GetWithCookieAsync(NewBrowser(later), CookieOf(first), "/api/course");

        Assert.StartsWith("__Host-learner=", CookieOf(progress), StringComparison.Ordinal);
        Assert.Equal(HttpStatusCode.OK, course.StatusCode);
        Assert.False(course.Headers.Contains("Set-Cookie"));
        Assert.True(course.Headers.CacheControl?.Public);
    }

    [PostgresTheory]
    [InlineData("Sec-Fetch-Site", "same-origin", HttpStatusCode.OK)]
    [InlineData("Sec-Fetch-Site", "same-site", HttpStatusCode.Forbidden)]
    [InlineData("Sec-Fetch-Site", "cross-site", HttpStatusCode.Forbidden)]
    [InlineData("Origin", "https://localhost", HttpStatusCode.OK)]
    [InlineData("Origin", "https://other.localhost", HttpStatusCode.Forbidden)]
    [InlineData("Origin", "http://localhost", HttpStatusCode.Forbidden)]
    [InlineData("Origin", "null", HttpStatusCode.Forbidden)]
    public async Task OnlyThisSiteCanReadOrChangeProgress(string header, string value, HttpStatusCode expected)
    {
        _browser.DefaultRequestHeaders.Add(header, value);

        using var response = await SendAsync(_browser, NewKey());
        using var progress = await _browser.GetAsync("/api/progress");
        using var course = await _browser.GetAsync("/api/course");

        Assert.Equal(expected, response.StatusCode);
        Assert.Equal(expected, progress.StatusCode);
        Assert.Equal(HttpStatusCode.OK, course.StatusCode);
    }

    [PostgresFact]
    public async Task AGuestWhoIsMarkedAsDeletedGetsEverythingBackByOpeningTheApp()
    {
        using var first = await SendAsync(_browser, NewKey(), New(Lesson));
        var learner = await ReadLearnerAsync(first);
        await released.Database.ExecuteAsync(
            $"UPDATE progress.learners SET last_seen_at = now() - interval '13 months', deleted_at = now() WHERE id = '{learner}'");

        using var progress = await _browser.GetAsync("/api/progress");

        Assert.Equal(1, await ReadRevisionAsync(progress));
        Assert.True(await released.Database.QueryAsync<bool>(
            $"SELECT deleted_at IS NULL FROM progress.learners WHERE id = '{learner}'"));
    }

    [PostgresFact]
    public async Task AGuestTheServerHasLostStartsAgainWithTheirKey()
    {
        var key = NewKey();
        using var first = await SendAsync(_browser, key);
        await released.Database.ExecuteAsync(
            $"DELETE FROM progress.learners WHERE guest_key_hash = '\\x{HashOf(key)}'");

        using var progress = await _browser.GetAsync("/api/progress");
        using var refused = await SendAsync(_browser, null, New(Lesson));
        using var again = await SendAsync(_browser, key, New(Lesson));

        Assert.Equal(HttpStatusCode.NoContent, progress.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, refused.StatusCode);
        Assert.Equal(1, await ReadRevisionAsync(again));
    }

    public static TheoryData<string> BadRequests =>
    [
        "",
        "{}",
        """{ "events": null }""",
        """{ "events": [null] }""",
        """{ "events": [{ "kind": "unknown" }] }""",
        """{ "guestKey": "KEY", "events": [EVENT] }""".Replace(
            "EVENT", TypedAnswer.Replace("ID", Guid.NewGuid().ToString(), StringComparison.Ordinal)
                .Replace("🐈", @"\u0000", StringComparison.Ordinal), StringComparison.Ordinal),
        """{ "guestKey": "KEY", "events": [EVENT] }""".Replace(
            "EVENT", TypedAnswer.Replace("ID", Guid.NewGuid().ToString(), StringComparison.Ordinal)
                .Replace("\"exercise\": \"typing\", ", "", StringComparison.Ordinal), StringComparison.Ordinal),
        """{ "guestKey": "KEY", "events": [EVENT] }""".Replace(
            "EVENT", TypedAnswer.Replace("ID", Guid.NewGuid().ToString(), StringComparison.Ordinal)
                .Replace("🐈", @"\ud83d", StringComparison.Ordinal), StringComparison.Ordinal),
        """{ "guestKey": "KEY", "events": [{}] }""",
        Body(Lesson),
        Body(New(Answer).Replace("\"isRight\": false,", "", StringComparison.Ordinal)),
        Body(New(Answer).Replace("\"w-kate\"", "null", StringComparison.Ordinal)),
        Body(New(Lesson).Replace("raides-1", "Not an id", StringComparison.Ordinal)),
        Body(New(Settings).Replace("\"haptics\": true,", "", StringComparison.Ordinal)),
        Body(New(Lesson)).Replace("KEY", "short", StringComparison.Ordinal),
    ];

    [PostgresTheory]
    [MemberData(nameof(BadRequests))]
    public async Task ABadRequestIsRefusedAndCreatesNobody(string body)
    {
        var before = await CountGuestsAsync();

        using var response = await PostAsync(_browser, body.Replace("KEY", NewKey(), StringComparison.Ordinal));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(before, await CountGuestsAsync());
    }

    [PostgresFact]
    public async Task ProgressFromBeforeIsImportedOnce()
    {
        var import = New(Import);

        using var tooEarly = await PostAsync(_browser, import, "import");
        using var guest = await SendAsync(_browser, NewKey());
        using var first = await PostAsync(_browser, import, "import");
        using var events = await SendAsync(_browser, null, New(Lesson));
        using var again = await PostAsync(_browser, import, "import");
        using var another = await PostAsync(_browser, New(Import), "import");

        Assert.Equal(HttpStatusCode.Unauthorized, tooEarly.StatusCode);
        Assert.Equal(1, await ReadRevisionAsync(first));
        Assert.Equal(2, await ReadRevisionAsync(events));
        AssertJson(await events.Content.ReadAsStringAsync(), await again.Content.ReadAsStringAsync());
        Assert.Contains("\"raides-1\":3", await again.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Equal(HttpStatusCode.Conflict, another.StatusCode);
    }

    public static TheoryData<string, string> BadImports => new()
    {
        { "\"raides-1\": 2", "\"raides-1\": 1.5" },
        { "\"2026-12-28\": 15", "\"yesterday\": 15" },
        { """{ "strength": 2, "dueAt": "2026-12-30T10:00:00Z" }""", "null" },
        { "\"strength\": 2,", "" },
        { "\"strength\": 2", "\"strength\": 10" },
        { "\"progress\"", "\"other\"" },
    };

    [PostgresTheory]
    [MemberData(nameof(BadImports))]
    public async Task ABadImportIsRefused(string good, string bad)
    {
        Assert.Contains(good, Import, StringComparison.Ordinal);

        using var response = await PostAsync(
            _browser, New(Import).Replace(good, bad, StringComparison.Ordinal), "import");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [PostgresFact]
    public async Task OneAddressCannotMakeGuestsWithoutEnd()
    {
        await using var api = released.StartAnother();
        var key = NewKey();
        using var known = await SendAsync(NewBrowser(api), key);
        for (var i = 1; i < NewGuestLimit.PerHour; i++)
        {
            using var allowed = await SendAsync(NewBrowser(api), NewKey());
            Assert.Equal(HttpStatusCode.OK, allowed.StatusCode);
        }

        using var refused = await SendAsync(NewBrowser(api), NewKey());
        using var stillKnown = await SendAsync(NewBrowser(api), key);

        Assert.Equal(HttpStatusCode.TooManyRequests, refused.StatusCode);
        Assert.Equal(HttpStatusCode.OK, stillKnown.StatusCode);
    }

    [PostgresFact]
    public async Task OpeningTheAppCountsAsAVisitOnceADay()
    {
        var key = NewKey();
        using var first = await SendAsync(_browser, key);
        var guest = $"guest_key_hash = '\\x{HashOf(key)}'";

        Assert.False(await VisitAsync("23 hours"));
        Assert.True(await VisitAsync("25 hours"));

        async Task<bool> VisitAsync(string after)
        {
            await released.Database.ExecuteAsync(
                $"UPDATE progress.learners SET last_seen_at = now() - interval '{after}' WHERE {guest}");
            await _browser.GetStringAsync("/api/progress");
            return await released.Database.QueryAsync<bool>(
                $"SELECT last_seen_at > now() - interval '1 hour' FROM progress.learners WHERE {guest}");
        }
    }

    [PostgresFact]
    public async Task ALateRequestWithAnEndedKeyMakesNobody()
    {
        var key = NewKey();
        await released.Database.ExecuteAsync(
            $"INSERT INTO accounts.ended_guest_keys VALUES ('\\x{HashOf(key)}', null, now())");
        var before = await CountGuestsAsync();

        using var response = await SendAsync(_browser, key, New(Answer));

        Assert.Equal(HttpStatusCode.Gone, response.StatusCode);
        Assert.False(response.Headers.Contains("Set-Cookie"));
        Assert.Equal(before, await CountGuestsAsync());
    }

    private static HttpClient NewBrowser(WebApplicationFactory<Program> api) =>
        api.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });

    private static string NewKey() => Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));

    private static string HashOf(string key) =>
        Convert.ToHexStringLower(SHA256.HashData(Base64Url.DecodeFromChars(key)));

    private static string New(string sent) => sent.Replace("ID", Guid.NewGuid().ToString(), StringComparison.Ordinal);

    private static string Body(params string[] events) =>
        $$"""{ "guestKey": "KEY", "events": [{{string.Join(", ", events)}}] }""";

    private static string NoKey(params string[] events) =>
        Body(events).Replace("\"KEY\"", "null", StringComparison.Ordinal);

    private static Task<HttpResponseMessage> SendAsync(HttpClient browser, string? key, params string[] events) =>
        PostAsync(browser, key is null
            ? NoKey(events)
            : Body(events).Replace("KEY", key, StringComparison.Ordinal));

    private static async Task<HttpResponseMessage> PostAsync(HttpClient browser, string body, string to = "events")
    {
        using var content = new StringContent(body, Encoding.UTF8, "application/json");
        return await browser.PostAsync($"/api/progress/{to}", content);
    }

    private static string CookieOf(HttpResponseMessage response) =>
        response.Headers.GetValues("Set-Cookie").Single().Split(';')[0];

    private static async Task<HttpResponseMessage> GetWithCookieAsync(
        HttpClient browser, string cookie, string path = "/api/progress")
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        request.Headers.Add("Cookie", cookie);
        return await browser.SendAsync(request);
    }

    private static async Task<int> ReadRevisionAsync(HttpResponseMessage response) =>
        (await ReadAsync(response)).GetProperty("revision").GetInt32();

    private static async Task<string> ReadLearnerAsync(HttpResponseMessage response) =>
        (await ReadAsync(response)).GetProperty("learner").GetString()!;

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    private static void AssertJson(string expected, string actual)
    {
        using var wanted = JsonDocument.Parse(expected);
        using var got = JsonDocument.Parse(actual);
        Assert.True(JsonElement.DeepEquals(wanted.RootElement, got.RootElement), actual);
    }

    private Task<long> CountGuestsAsync() =>
        released.Database.QueryAsync<long>("SELECT count(*) FROM progress.learners");

    private sealed class LaterClock(TimeSpan later) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => base.GetUtcNow() + later;
    }
}
