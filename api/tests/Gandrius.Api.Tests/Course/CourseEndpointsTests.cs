using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Application.Course;
using Gandrius.Infrastructure.Course.Import;
using Gandrius.Tests.Support;

namespace Gandrius.Api.Tests.Course;

public sealed class CourseEndpointsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>
{
    private readonly HttpClient _client = released.Api.CreateClient();

    [PostgresFact]
    public async Task TheCourseHasEveryLevelTopicAndLesson()
    {
        var course = await ReadAsync("/api/course");

        var topics = TopicsOf(course).ToList();
        var lessons = topics.SelectMany(topic => topic.GetProperty("lessons").EnumerateArray()).ToList();
        Assert.Equal(1, course.GetProperty("version").GetInt32());
        Assert.Equal(7, course.GetProperty("levels").GetArrayLength());
        Assert.Equal(85, topics.Count);
        Assert.Equal((529, 1198), (lessons.Count, lessons.Sum(lesson => lesson.GetProperty("parts").GetInt32())));
        Assert.Equal(1046, lessons.SelectMany(lesson => Texts(lesson.GetProperty("itemIds"))).Distinct().Count());
        AssertJson(
            """
            {
              "id": "kambarys-1", "name": "Lesson 1", "kind": "new", "parts": 3,
              "itemIds": ["1w-lova", "1w-stalas", "1p-kambarys", "1d-ant-stalo", "1d-prie-lovos"],
              "topicId": "kambarys", "level": 1
            }
            """,
            lessons.Single(lesson => lesson.GetProperty("id").GetString() == "kambarys-1"));
        Assert.Equal(
            ["new", "variations", "reminder", "new", "variations", "review"],
            topics.Single(topic => topic.GetProperty("id").GetString() == "kambarys")
                .GetProperty("lessons").EnumerateArray().Select(lesson => lesson.GetProperty("kind").GetString()));
    }

    [PostgresFact]
    public async Task TheSourceOfAReleaseIsTheCourseAsItWasWritten()
    {
        var releases = await ReadAsync("/api/course/releases");
        using var answer = await _client.GetAsync("/api/course/releases/1/source");
        var source = await answer.Content.ReadAsStringAsync();

        AssertJson("""{ "versions": [1], "live": 1, "lastFromGit": null }""", releases);
        Assert.Equal("application/json", answer.Content.Headers.ContentType?.MediaType);
        Assert.Equal(CourseJson.Write(ReleaseSource.OfFiles(CourseFiles.Read(RealCourse.Root), live: null)), source);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync("/api/course/releases/2/source")).StatusCode);
    }

    [PostgresFact]
    public async Task TheCourseIsOnlySentAgainWhenItChanged()
    {
        using var first = await _client.GetAsync("/api/course");
        var tag = first.Headers.ETag!;
        using var again = await GetCourseUnlessAsync(tag);
        using var throughCdn = await GetCourseUnlessAsync(new EntityTagHeaderValue(tag.Tag, isWeak: true));
        using var other = await GetCourseUnlessAsync(new EntityTagHeaderValue("\"other\""));

        Assert.Equal("public, no-cache", first.Headers.CacheControl?.ToString());
        Assert.Contains("stale-while-revalidate=", first.Headers.GetValues("Vercel-CDN-Cache-Control").Single());
        Assert.Equal(HttpStatusCode.NotModified, again.StatusCode);
        Assert.Equal(tag, again.Headers.ETag);
        Assert.False(again.Headers.Contains("Vercel-CDN-Cache-Control")); // It must keep the course, not an empty answer.
        Assert.Empty(await again.Content.ReadAsByteArrayAsync());
        Assert.Equal(HttpStatusCode.NotModified, throughCdn.StatusCode);
        Assert.Equal(HttpStatusCode.OK, other.StatusCode);
    }

    [PostgresFact]
    public async Task ALessonHasEverythingToPlayIt()
    {
        var lesson = await ReadAsync("/api/course/1/lessons/kambarys-1");

        var items = lesson.GetProperty("items");
        Assert.Equal(
            Texts(lesson.GetProperty("lesson").GetProperty("itemIds")),
            items.EnumerateArray().Select(item => item.GetProperty("id").GetString()));
        AssertJson("""{ "kind": "word", "id": "1w-lova", "lt": "lova", "en": "bed", "syllables": null }""", items[0]);
        AssertJson(
            """
            {
              "kind": "phrase", "id": "1p-kambarys", "lt": "Čia mano kambarys.", "en": "This is my room.",
              "alternatives": ["Tai mano kambarys.", "Čia yra mano kambarys."], "decoys": ["kas", "yra"]
            }
            """,
            items[2]);
        AssertJson(
            """
            {
              "kind": "drill", "id": "1d-ant-stalo", "lt": "Knyga yra ant stal[o].", "en": "The book is on the table.",
              "options": [
                { "text": "o", "name": "genitive" }, { "text": "as", "name": "nominative" }, { "text": "ą", "name": "accusative" }
              ],
              "tip": "ant (on) takes the genitive: stalas becomes stalo.",
              "form": "genitive", "use": "ant", "syllables": null
            }
            """,
            items[3]);
        var wrongOptions = lesson.GetProperty("wrongOptions").EnumerateArray().ToList();
        Assert.Equal(14, wrongOptions.Count);
        Assert.Equal(["1w-kede", "1w-langas", "w-kate"], wrongOptions.Take(3).Select(item => item.GetProperty("id").GetString()));
        Assert.All(wrongOptions, item => Assert.Equal("word", item.GetProperty("kind").GetString()));
    }

    [PostgresFact]
    public async Task EveryLineComesOnceAndCanBeKeptForever()
    {
        var taught = TopicsOf(await ReadAsync("/api/course"))
            .SelectMany(topic => topic.GetProperty("lessons").EnumerateArray())
            .SelectMany(lesson => Texts(lesson.GetProperty("itemIds")))
            .ToHashSet();

        var content = await ReadForeverAsync("/api/course/1/items");

        var items = content.GetProperty("items").EnumerateArray().ToList();
        Assert.Equal(1, content.GetProperty("version").GetInt32());
        Assert.Equal(taught.Count, items.Count);
        Assert.True(taught.SetEquals(items.Select(item => item.GetProperty("id").GetString())));
        AssertJson(
            """{ "kind": "word", "id": "1w-lova", "lt": "lova", "en": "bed", "syllables": null }""",
            items.Single(item => item.GetProperty("id").GetString() == "1w-lova"));
    }

    [PostgresFact]
    public async Task EveryLessonAndTopicCanBeReadAndKeptForever()
    {
        foreach (var topic in TopicsOf(await ReadAsync("/api/course")))
        {
            var notes = await ReadForeverAsync($"/api/course/1/topics/{topic.GetProperty("id")}");
            Assert.True(JsonElement.DeepEquals(topic, notes.GetProperty("topic")));
            foreach (var lesson in topic.GetProperty("lessons").EnumerateArray())
            {
                var content = await ReadForeverAsync($"/api/course/1/lessons/{lesson.GetProperty("id")}");
                Assert.True(JsonElement.DeepEquals(lesson, content.GetProperty("lesson")));
            }

            Assert.Equal(
                topic.GetProperty("lessons").EnumerateArray()
                    .Where(lesson => lesson.GetProperty("kind").GetString() == "new")
                    .SelectMany(lesson => Texts(lesson.GetProperty("itemIds"))).Distinct(),
                notes.GetProperty("items").EnumerateArray().Select(item => item.GetProperty("id").GetString()));
        }
    }

    [PostgresFact]
    public async Task AWordHasItsFormsAndTheLinesThatSayIt()
    {
        AssertJson(
            """
            {
              "version": 1,
              "forms": [{
                "gender": "feminine",
                "one": {
                  "nominative": "lova", "genitive": "lovos", "dative": "lovai", "accusative": "lovą",
                  "instrumental": "lova", "locative": "lovoje", "vocative": "lova"
                },
                "many": {
                  "nominative": "lovos", "genitive": "lovų", "dative": "lovoms", "accusative": "lovas",
                  "instrumental": "lovomis", "locative": "lovose", "vocative": "lovos"
                }
              }],
              "uses": [
                { "itemId": "1d-prie-lovos", "form": "lovos" },
                { "itemId": "2d-yra-lova", "form": "lova" },
                { "itemId": "3d-kloju-lova", "form": "lovą" }
              ]
            }
            """,
            await ReadForeverAsync("/api/course/1/words/1w-lova"));
    }

    [PostgresFact]
    public async Task AsksTheDatabaseAsLittleAsPossible()
    {
        await using var fresh = released.StartAnother();
        using var client = fresh.CreateClient();
        Task<int> CountAsync(string path) => fresh.CountQueriesAsync(() => client.GetStringAsync(path));

        Assert.Equal(0, await CountAsync("/api/health"));
        Assert.Equal(1, await CountAsync("/api/course/1/lessons/raides-1"));
        Assert.Equal(0, await CountAsync("/api/course/1/lessons/raides-2"));
        Assert.Equal(0, await CountAsync("/api/course/1/topics/raides"));
        Assert.Equal(0, await CountAsync("/api/course/1/items"));
        Assert.Equal(1, await CountAsync("/api/course"));
    }

    [PostgresFact]
    public async Task WhatDoesNotExistIsNotFoundAndNotKept()
    {
        foreach (var path in (string[])
            ["2/items", "2/lessons/raides-1", "1/lessons/raides-9", "1/topics/nothing", "1/words/nothing", "1/words/1p-kambarys", "0/topics/raides", "x/topics/raides"])
        {
            using var response = await _client.GetAsync($"/api/course/{path}");

            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
            Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
            Assert.Null(response.Headers.CacheControl);
        }
    }

    [PostgresFact]
    public async Task NobodyKeepsACourseWithLinesLeftOut()
    {
        await released.Database.ExecuteAsync(
            """
            INSERT INTO course.releases (number, released_at, content_hash, content) VALUES (900, now(), 'later', '{
              "levels": [{ "number": 1, "name": "First words", "topics": [
                { "id": "raides", "name": "", "translation": "", "grammar": "", "lessons": [["w-suo", "t-suo"]] }] }],
              "lines": [
                { "id": "w-suo", "content": { "kind": "word", "text": "šuo", "translation": "dog" } },
                { "id": "t-suo", "content": { "kind": "later", "text": "šuo", "translation": "dog" } }]
            }')
            """);

        foreach (var path in (string[])["items", "lessons/raides-1", "topics/raides", "words/w-suo"])
        {
            using var response = await _client.GetAsync($"/api/course/900/{path}");

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
        }
    }

    private async Task<JsonElement> ReadAsync(string path) => await _client.GetFromJsonAsync<JsonElement>(path);

    private async Task<JsonElement> ReadForeverAsync(string path)
    {
        using var response = await _client.GetAsync(path);
        Assert.Equal(TimeSpan.FromDays(365), response.Headers.CacheControl?.MaxAge);
        Assert.Contains("immutable", response.Headers.CacheControl!.ToString(), StringComparison.Ordinal);
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    private async Task<HttpResponseMessage> GetCourseUnlessAsync(EntityTagHeaderValue tag)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/course");
        request.Headers.IfNoneMatch.Add(tag);
        return await _client.SendAsync(request);
    }

    private static IEnumerable<JsonElement> TopicsOf(JsonElement course) =>
        course.GetProperty("levels").EnumerateArray().SelectMany(level => level.GetProperty("topics").EnumerateArray());

    private static IEnumerable<string?> Texts(JsonElement list) => list.EnumerateArray().Select(text => text.GetString());

    private static void AssertJson(string expected, JsonElement actual)
    {
        using var document = JsonDocument.Parse(expected);
        Assert.True(JsonElement.DeepEquals(document.RootElement, actual), actual.GetRawText());
    }
}
