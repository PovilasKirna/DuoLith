using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Tests.Course;
using Gandrius.Infrastructure.Recordings;
using Gandrius.Tests.Support;

namespace Gandrius.Api.Tests.Recordings;

public sealed class RecordingEndpointsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>
{
    private readonly HttpClient _client = released.Api.CreateClient();

    [PostgresFact]
    public async Task EachTextHasTheRecordingItPlaysNow()
    {
        // Without the ones for talks, which would count too.
        var folder = Directory.CreateTempSubdirectory("gandrius-recordings-");
        folder.CreateSubdirectory("course");
        File.Copy(
            Path.Combine(RealCourse.Root, "course", "recordings.yaml"), Path.Combine(folder.FullName, "course", "recordings.yaml"));
        var onTheList = RecordingList.Read(folder.FullName).Count;
        Assert.Equal(
            (0, $"Added {onTheList} recordings. The store needed 0 of them." + Environment.NewLine),
            await released.Api.RunAsync("import-recordings", folder.FullName));
        folder.Delete(recursive: true);
        using var first = await _client.GetAsync("/api/recordings");
        using var again = await GetUnlessAsync(first);

        var recordings = await first.Content.ReadFromJsonAsync<List<JsonElement>>();
        Assert.Equal(onTheList, recordings!.Count);
        var eye = recordings.Single(recording => recording.GetProperty("text").GetString() == "akis");
        Assert.Equal(
            ("alice", "list", 45, 64),
            (eye.GetProperty("voice").GetString(), eye.GetProperty("way").GetString(),
                eye.GetProperty("number").GetInt32(), eye.GetProperty("hash").GetString()!.Length));
        Assert.Equal("public, no-cache", first.Headers.CacheControl?.ToString());
        Assert.Equal(HttpStatusCode.NotModified, again.StatusCode);

        // Another recording is a new version, because learners hear it the next time they open the app.
        await released.Database.ExecuteAsync("""
            INSERT INTO course.recordings (hash, text, voice, way, added_at) VALUES ('new', 'akis', 'Rima', 'Alone', now());
            UPDATE course.spoken SET hash = 'new' WHERE text = 'akis';
            """);
        using var changed = await GetUnlessAsync(first);
        Assert.Contains("\"new\"", await changed.Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    [PostgresFact]
    public async Task TheLinesOfTalksHaveAListOfTheirOwn()
    {
        const string address = "/api/recordings/talks";
        using var empty = await _client.GetAsync(address);
        await released.Database.ExecuteAsync("""
            INSERT INTO course.recordings (hash, text, voice, way, added_at)
            VALUES ('t1', 'made up', 'Rima', 'Alone', now()), ('t2', 'made up', 'Zilvinas', 'Alone', now());
            INSERT INTO course.spoken_by_voice (text, voice, hash)
            VALUES ('made up', 'Zilvinas', 't2'), ('made up', 'Rima', 't1');
            """);
        using var filled = await _client.GetAsync(address);
        using var again = await GetUnlessAsync(filled, address);

        Assert.Equal("[]", await empty.Content.ReadAsStringAsync());
        Assert.Equal(
            [("rima", "t1"), ("zilvinas", "t2")],
            (await filled.Content.ReadFromJsonAsync<List<JsonElement>>())!
                .Select(one => (one.GetProperty("voice").GetString(), one.GetProperty("hash").GetString())));
        Assert.Equal(HttpStatusCode.NotModified, again.StatusCode);
        Assert.DoesNotContain("made up", await _client.GetStringAsync("/api/recordings"), StringComparison.Ordinal);
    }

    [PostgresFact]
    public async Task AListThatIsNotThereAddsNothing()
    {
        var (exitCode, output) = await released.Api.RunAsync("import-recordings", "nowhere");

        Assert.Equal(1, exitCode);
        Assert.EndsWith("No recording was added." + Environment.NewLine, output, StringComparison.Ordinal);
    }

    private async Task<HttpResponseMessage> GetUnlessAsync(HttpResponseMessage known, string address = "/api/recordings")
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, address);
        request.Headers.IfNoneMatch.Add(known.Headers.ETag!);
        return await _client.SendAsync(request);
    }
}
