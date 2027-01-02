using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Gandrius.Api.Tests.Course;
using Gandrius.Application.Admin;
using Gandrius.Application.Recordings;
using Gandrius.Tests.Support;

namespace Gandrius.Api.Tests.Admin;

public sealed class SoundEndpointsTests : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly ReleasedCourse _released;
    private readonly Panel? _panel;

    // Each test has a text of its own, because they share a database.
    private readonly string _text = $"kava {Guid.NewGuid():N}";

    public SoundEndpointsTests(ReleasedCourse released)
    {
        _released = released;
        _panel = TestDatabase.IsAvailable ? new Panel(released) : null;
    }

    private FakeVoices Voices => _panel!.Voices;

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task ANewOneIsKeptBesideTheOthersUntilSomeoneChoosesIt()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var first = await MakeAsync(ona, NewOrder(voice: "rima"));
        await ChooseAsync(ona, first.Hash);

        var second = await MakeAsync(ona, NewOrder(voice: "zilvinas"));

        Assert.Equal([$"Rima: {_text}.", $"Zilvinas: {_text}."], Voices.Read);
        Assert.Equal([second, first], Voices.Saved.Select(file => second.Hash == file.Hash ? second : first).Reverse());
        Assert.Equal([$"zilvinas {second.Hash}", $"rima {first.Hash} spoken"], await ListAsync(ona));
        Assert.Equal(first.Hash, await FindSpokenAsync());

        await ChooseAsync(ona, second.Hash);
        await ChooseAsync(ona, second.Hash);

        Assert.Equal([$"zilvinas {second.Hash} spoken", $"rima {first.Hash}"], await ListAsync(ona));
        Assert.Equal(second.Hash, await FindSpokenAsync());
        Assert.Equal(
            [$"null > {first.Hash} by {ona.Learner}", $"{first.Hash} > {second.Hash} by {ona.Learner}"],
            await _released.Database.QueryAsync<string[]>(
                $"""
                SELECT array_agg(coalesce(before ->> 'hash', 'null') || ' > ' || (after ->> 'hash') || ' by ' || "by" ORDER BY id)
                FROM admin.changes WHERE kind = 'RecordingChosen' AND subject = '{_text}'
                """));
    }

    [PostgresFact]
    public async Task ARecordingComesWithWhatWasTypedForIt()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        await MakeAsync(ona, NewOrder(reads: _text.ToUpperInvariant()));

        foreach (var place in (string[])["", "&inTalksBy=rima"])
        {
            var recordings = await ona.Browser.GetFromJsonAsync<List<JsonElement>>($"/api/admin/recordings?text={_text}{place}");
            Assert.Equal(_text.ToUpperInvariant(), Assert.Single(recordings!).GetProperty("reads").GetString());
        }
    }

    [PostgresFact]
    public async Task TheChosenOneCountsAsRightUnlessSomeoneHasSaidOtherwise()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var good = await MakeAsync(ona, NewOrder());
        var bad = await MakeAsync(ona, NewOrder());
        using (var response = await ona.Browser.PostAsJsonAsync("/api/admin/checks", new
        {
            by = ona.Learner,
            checks = new[] { new { id = Guid.NewGuid(), lineId = "w-kava", subject = "sound", hash = bad.Hash, isRight = false, at = DateTimeOffset.UtcNow } },
            takenBack = Array.Empty<Guid>(),
        }))
        {
            Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        }

        await ChooseAsync(ona, good.Hash);
        await ChooseAsync(ona, bad.Hash);
        await ChooseAsync(ona, good.Hash);

        var checks = await ona.Browser.GetFromJsonAsync<List<JsonElement>>("/api/admin/checks");
        Assert.True(checks!.Single(check => check.GetProperty("hash").GetString() == good.Hash).GetProperty("isRight").GetBoolean());
        Assert.False(checks!.Single(check => check.GetProperty("hash").GetString() == bad.Hash).GetProperty("isRight").GetBoolean());
        Assert.Equal(2, await _released.Database.QueryAsync<long>(
            $"SELECT count(*) FROM course.checks WHERE hash IN ('{good.Hash}', '{bad.Hash}')"));
    }

    [PostgresFact]
    public async Task ANewOneThatSoundsRightIsChosenWithTheSameAnswer()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var made = await MakeAsync(ona, NewOrder());
        await CheckAsync(ona, NewCheck(made.Hash, isRight: false, chosenFor: _text), NewCheck(made.Hash, isRight: true));
        Assert.Null(await FindSpokenAsync());

        await CheckAsync(ona, NewCheck(made.Hash, isRight: true, chosenFor: _text));

        Assert.Equal(made.Hash, await FindSpokenAsync());
        Assert.Equal((3L, 1L), (
            await _released.Database.QueryAsync<long>($"SELECT count(*) FROM course.checks WHERE hash = '{made.Hash}'"),
            await CountChoicesAsync()));
    }

    [PostgresFact]
    public async Task SendingTheAnswerAgainDoesNotUndoALaterChoice()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var first = await MakeAsync(ona, NewOrder());
        var second = await MakeAsync(ona, NewOrder());
        var right = NewCheck(first.Hash, isRight: true, chosenFor: _text);
        await CheckAsync(ona, right);
        await ChooseAsync(ona, second.Hash);

        await CheckAsync(ona, right);

        Assert.Equal(second.Hash, await FindSpokenAsync());
        Assert.Equal(2, await CountChoicesAsync());
    }

    [PostgresFact]
    public async Task AnAnswerFromAPhoneThatWasOfflineDoesNotBeatWhatWasSaidSince()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var jonas = await _panel.NewMemberAsync(Role.Editor);
        var (rejected, good, other) = (
            await MakeAsync(ona, NewOrder()), await MakeAsync(ona, NewOrder()), await MakeAsync(ona, NewOrder()));
        var hourAgo = DateTimeOffset.UtcNow.AddHours(-1);

        await CheckAsync(jonas, NewCheck(rejected.Hash, isRight: false));
        await CheckAsync(ona, NewCheck(rejected.Hash, isRight: true, chosenFor: _text, at: hourAgo));
        Assert.Null(await FindSpokenAsync());

        // Two that waited count in the order in which they were given.
        await CheckAsync(
            ona,
            NewCheck(other.Hash, isRight: true, chosenFor: _text, at: hourAgo),
            NewCheck(good.Hash, isRight: true, chosenFor: _text, at: hourAgo.AddMinutes(1)));
        Assert.Equal(good.Hash, await FindSpokenAsync());

        await ChooseAsync(ona, other.Hash);
        await CheckAsync(ona, NewCheck(good.Hash, isRight: true, chosenFor: _text, at: hourAgo.AddMinutes(2)));
        Assert.Equal(other.Hash, await FindSpokenAsync());
    }

    [PostgresFact]
    public async Task AnOlderAnswerDoesNotReplaceOneThatWasFoundRightSince()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var (current, other) = (await MakeAsync(ona, NewOrder()), await MakeAsync(ona, NewOrder()));
        var hourAgo = DateTimeOffset.UtcNow.AddHours(-1);
        await CheckAsync(ona, NewCheck(current.Hash, isRight: true, chosenFor: _text, at: hourAgo));
        await CheckAsync(ona, NewCheck(current.Hash, isRight: true, at: hourAgo.AddMinutes(2)));

        await CheckAsync(ona, NewCheck(other.Hash, isRight: true, chosenFor: _text, at: hourAgo.AddMinutes(1)));
        Assert.Equal(current.Hash, await FindSpokenAsync());

        await CheckAsync(ona, NewCheck(other.Hash, isRight: true, chosenFor: _text, at: hourAgo.AddMinutes(3)));
        Assert.Equal(other.Hash, await FindSpokenAsync());
    }

    [PostgresFact]
    public async Task WhoMayNotChooseOnlySaysThatItSoundsRight()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var jonas = await _panel.NewMemberAsync(Role.Editor);
        var made = await MakeAsync(ona, NewOrder());

        await CheckAsync(jonas, NewCheck(made.Hash, isRight: true, chosenFor: _text));

        Assert.Null(await FindSpokenAsync());
        Assert.Equal(1, await _released.Database.QueryAsync<long>(
            $"SELECT count(*) FROM course.checks WHERE hash = '{made.Hash}'"));
    }

    [PostgresFact]
    public async Task ACheckThatIsBeingSavedIsNotMissed()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var made = await MakeAsync(ona, NewOrder());
        var check = $"('{Guid.NewGuid()}', 'w-kava', 'Sound', '{made.Hash}', false, now(), '{ona.Learner}')";
        var saving = _released.Database.ExecuteAsync(
            $"""
            SELECT pg_advisory_xact_lock(7201006);
            INSERT INTO course.checks (id, line_id, subject, hash, is_right, at, "by") VALUES {check};
            SELECT pg_sleep(1);
            """);
        await Task.Delay(300);

        await ChooseAsync(ona, made.Hash);

        await saving;
        Assert.Equal(1, await _released.Database.QueryAsync<long>(
            $"SELECT count(*) FROM course.checks WHERE hash = '{made.Hash}'"));
    }

    [PostgresFact]
    public async Task ChoosingTheSameOneAgainSaysThatItSoundsRight()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var made = await MakeAsync(ona, NewOrder());
        await _released.Database.ExecuteAsync(
            $"INSERT INTO course.spoken (text, hash) VALUES ('{_text}', '{made.Hash}')");

        await ChooseAsync(ona, made.Hash);

        Assert.Equal((1L, 0L), (
            await _released.Database.QueryAsync<long>($"SELECT count(*) FROM course.checks WHERE hash = '{made.Hash}'"),
            await _released.Database.QueryAsync<long>($"SELECT count(*) FROM admin.changes WHERE subject = '{_text}'")));
    }

    [PostgresFact]
    public async Task ALineSaysHowManyNewOnesThereAre()
    {
        await _released.Api.RunAsync("import-recordings", RealCourse.Root);
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        Assert.Equal((0, null), await FindNewAsync());

        var middle = await MakeAsync(ona, NewOrder(text: "Kava"));
        var last = await MakeAsync(ona, NewOrder(text: "kava"));
        Assert.Equal((2, last.Hash), await FindNewAsync());

        await ChooseAsync(ona, middle.Hash, "kava");
        Assert.Equal((1, last.Hash), await FindNewAsync());

        async Task<(int Count, string? Newest)> FindNewAsync()
        {
            var line = (await ona.Browser.GetFromJsonAsync<JsonElement>("/api/admin/lines")).GetProperty("lines").EnumerateArray()
                .First(line => line.GetProperty("lt").GetString() == "kava");
            var newest = line.GetProperty("newest");
            return (line.GetProperty("newRecordings").GetInt32(),
                newest.ValueKind == JsonValueKind.Null ? null : newest.GetProperty("hash").GetString());
        }
    }

    [PostgresFact]
    public async Task AWordIsCutOutFromBehindOthers()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);

        var word = await MakeAsync(ona, NewOrder(way: "words-before", reads: $"Labas. Čia yra {_text}. {_text}."));

        Assert.Equal("words-before", word.Way);
        Assert.StartsWith("last of 3 ", Encoding.UTF8.GetString(Voices.Saved.Single().Content.Span), StringComparison.Ordinal);
    }

    [PostgresFact]
    public async Task ASentenceKeepsWhatItSays()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);

        var word = await MakeAsync(
            ona, NewOrder(way: "sentence", reads: $"Čia yra {_text}.") with { Meaning = "Here is coffee." });

        Assert.Equal(("sentence", $"Čia yra {_text}.", "Here is coffee."), (word.Way, word.Says, word.Meaning));
    }

    [PostgresFact]
    public async Task PressingTwicePaysOnceAndSaysThatItIsBeingMade()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var ready = new TaskCompletionSource();
        Voices.Ready = ready.Task;
        var order = NewOrder();
        var first = SendAsync(ona, order);
        await WaitUntilAsync(() => Voices.Read.Count == 1);

        var second = await SendAsync(ona, order);
        Assert.Equal((null, null), (second.Recording, second.Problem));

        // The server stopped in the middle, or so it seems.
        var later = await _panel.LaterAsync(ona, TimeSpan.FromMinutes(3));
        Assert.Equal("no-answer", (await SendAsync(ona with { Browser = later }, order)).Problem);

        ready.SetResult();
        var made = await first;
        Assert.NotNull(made.Recording);
        Assert.Equal(made, await SendAsync(ona, order));
        Assert.Single(Voices.Read);
    }

    [PostgresFact]
    public async Task WhoeverGoesAwayStillGetsWhatTheyPaidFor()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var ready = new TaskCompletionSource();
        Voices.Ready = ready.Task;
        using var gone = new CancellationTokenSource();
        var sent = ona.Browser.PostAsJsonAsync("/api/admin/recordings", NewOrder(), gone.Token);
        await WaitUntilAsync(() => Voices.Read.Count == 1);

        // The test server only lets go of the request once it's done.
        await gone.CancelAsync();
        ready.SetResult();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => sent);

        Assert.Single(await ListAsync(ona));
    }

    [PostgresFact]
    public async Task EachProblemSaysWhetherItCostSomething()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var price = $"{_text}.".Length;

        await FailsAsync("no-credits", 0, () => Voices.Problem = SpeechProblem.NoCredits);
        await FailsAsync("refused", 0, () => Voices.Problem = SpeechProblem.Refused);
        await FailsAsync("no-answer", price, () => Voices.Problem = SpeechProblem.NoAnswer);
        Voices.Problem = null;
        await FailsAsync("not-saved", price, () => Voices.TakesFiles = false);
        Voices.TakesFiles = true;
        Voices.HasPause = false;
        var cut = await SendAsync(ona, NewOrder(way: "words-before", reads: $"Labas. {_text}."));
        Assert.Equal(("not-cut", $"Labas. {_text}.".Length), (cut.Problem, cut.Credits));

        Assert.Empty(await ListAsync(ona));
        Assert.Empty(Voices.Saved);

        async Task FailsAsync(string problem, int credits, Action prepare)
        {
            prepare();
            var order = NewOrder();
            Assert.Equal(new Made(null, problem, credits), await SendAsync(ona, order));

            // It's never tried again by itself, also when the page asks again.
            var read = Voices.Read.Count;
            Assert.Equal(new Made(null, problem, credits), await SendAsync(ona, order));
            Assert.Equal(read, Voices.Read.Count);
        }
    }

    [PostgresFact]
    public async Task AnotherPriceOrAnotherTextIsRefusedBeforeItIsPaid()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var good = NewOrder();

        foreach (var order in (Order[])
            [
                good with { Credits = good.Credits - 1 },
                good with { Reads = "Arbata.", Credits = 7 },
                good with { Id = Guid.Empty },
                good with { Way = "list" },
                good with { Voice = "somebody" },
            ])
        {
            using var response = await ona.Browser.PostAsJsonAsync("/api/admin/recordings", order);
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        }

        Assert.Empty(Voices.Read);
    }

    [PostgresFact]
    public async Task WithoutTheKeysNothingIsOrdered()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        Voices.CanMake = false;
        var order = NewOrder();

        using var response = await ona.Browser.PostAsJsonAsync("/api/admin/recordings", order);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.False((await ReadCreditsAsync(ona)).GetProperty("canMake").GetBoolean());
        Assert.Equal(0, await _released.Database.QueryAsync<long>(
            $"SELECT count(*) FROM course.recording_orders WHERE id = '{order.Id}'"));
    }

    [PostgresFact]
    public async Task WithoutTheKeysAnEarlierOrderStillSaysWhatBecameOfIt()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var order = NewOrder();
        var made = await MakeAsync(ona, order);
        Voices.CanMake = false;

        Assert.Equal(made, await MakeAsync(ona, order));
    }

    [PostgresFact]
    public async Task ThePageCanSayWhoUsedHowMuchThisMonth()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, "Ona");
        var jonas = await _panel.NewMemberAsync(Role.Admin, "Jonas");
        await _released.Database.ExecuteAsync("DELETE FROM course.recording_orders");
        await MakeAsync(ona, NewOrder());
        await MakeAsync(jonas, NewOrder());
        await MakeAsync(ona, NewOrder());
        var old = await MakeAsync(jonas, NewOrder());
        await _released.Database.ExecuteAsync(
            $"UPDATE course.recording_orders SET at = at - interval '32 days' WHERE hash = '{old.Hash}'");

        var used = (await ReadCreditsAsync(ona)).GetProperty("used").GetRawText();

        var price = $"{_text}.".Length;
        Assert.Equal($$"""[{"name":"Ona","credits":{{2 * price}}},{"name":"Jonas","credits":{{price}}}]""", used);
    }

    [PostgresFact]
    public async Task ARecordingOfAnotherTextCannotBeChosen()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var made = await MakeAsync(ona, NewOrder());

        using var response = await ona.Browser.PutAsJsonAsync(
            "/api/admin/spoken", new { lineId = "w-kava", text = "arbata", hash = made.Hash });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Null(await FindSpokenAsync());
    }

    [PostgresFact]
    public async Task ATalkCanPlayAnotherOneThanTheTextEverywhereElse()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var usual = await MakeAsync(ona, NewOrder(voice: "rima"));
        await ChooseAsync(ona, usual.Hash);
        Assert.Equal([$"rima {usual.Hash} spoken"], await ListAsync(ona, inTalksBy: "rima"));
        Assert.Empty(await ListAsync(ona, inTalksBy: "zilvinas"));

        var his = await MakeAsync(ona, NewOrder(voice: "zilvinas"));
        var hers = await MakeAsync(ona, NewOrder(voice: "rima"));
        await ChooseAsync(ona, his.Hash, inTalksBy: "zilvinas");
        await ChooseAsync(ona, hers.Hash, inTalksBy: "rima");

        Assert.Equal([$"zilvinas {his.Hash} spoken"], await ListAsync(ona, inTalksBy: "zilvinas"));
        Assert.Equal([$"rima {hers.Hash} spoken", $"rima {usual.Hash}"], await ListAsync(ona, inTalksBy: "rima"));
        Assert.Equal(usual.Hash, await FindSpokenAsync());
        Assert.Equal([hers.Hash, his.Hash], await ListSpokenInTalksAsync());
        var history = await ona.Browser.GetFromJsonAsync<JsonElement>($"/api/admin/history?words={Uri.EscapeDataString(_text)}");
        Assert.Equal([true, true, false], Entries(history).Select(entry => entry.GetProperty("isInTalks").GetBoolean()));

        await ChooseAsync(ona, usual.Hash, inTalksBy: "rima");
        Assert.Equal([usual.Hash, his.Hash], await ListSpokenInTalksAsync());

        static IEnumerable<JsonElement> Entries(JsonElement history) => history.GetProperty("entries").EnumerateArray();
    }

    [PostgresFact]
    public async Task AChoiceForTalksStaysWhenTheRestOfTheCourseGetsAnother()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var usual = await MakeAsync(ona, NewOrder(voice: "rima"));
        await ChooseAsync(ona, usual.Hash);

        // It's what they play already, but only because everything does.
        await ChooseAsync(ona, usual.Hash, inTalksBy: "rima");
        await ChooseAsync(ona, usual.Hash, inTalksBy: "rima");
        var newer = await MakeAsync(ona, NewOrder(voice: "rima"));
        await ChooseAsync(ona, newer.Hash);

        Assert.Equal(newer.Hash, await FindSpokenAsync());
        Assert.Equal([usual.Hash], await ListSpokenInTalksAsync());
        var history = await ona.Browser.GetFromJsonAsync<JsonElement>($"/api/admin/history?words={Uri.EscapeDataString(_text)}");
        Assert.Equal([false, true, false], history.GetProperty("entries").EnumerateArray().Select(entry => entry.GetProperty("isInTalks").GetBoolean()));
    }

    [PostgresFact]
    public async Task ATalkRefusesAnotherVoiceAndOneThatSaysMore()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var his = await MakeAsync(ona, NewOrder(voice: "zilvinas"));
        var longer = await MakeAsync(ona, NewOrder(way: "sentence", reads: $"Čia yra {_text}.") with { Meaning = "Here is coffee." });

        foreach (var hash in (string[])[his.Hash, longer.Hash])
        {
            using var response = await ona.Browser.PutAsJsonAsync(
                "/api/admin/spoken", new { lineId = "t-kavineje", text = _text, hash, inTalksBy = "rima" });
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            await CheckAsync(ona, NewCheck(hash, isRight: true, chosenFor: _text, inTalksBy: "rima"));
        }

        Assert.Empty(await ListAsync(ona, inTalksBy: "rima"));
        Assert.Empty(await ListSpokenInTalksAsync());
    }

    [PostgresFact]
    public async Task OnlyALaterChoiceForTheSameVoiceCountsMoreThanAnAnswer()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var his = await MakeAsync(ona, NewOrder(voice: "zilvinas"));
        var hers = await MakeAsync(ona, NewOrder(voice: "rima"));
        var before = DateTimeOffset.UtcNow;
        await ChooseAsync(ona, his.Hash);
        await ChooseAsync(ona, his.Hash, inTalksBy: "zilvinas");

        await CheckAsync(ona, NewCheck(hers.Hash, isRight: true, chosenFor: _text, at: before, inTalksBy: "rima"));
        Assert.Equal([hers.Hash, his.Hash], await ListSpokenInTalksAsync());

        var newer = await MakeAsync(ona, NewOrder(voice: "rima"));
        await CheckAsync(ona, NewCheck(newer.Hash, isRight: true, chosenFor: _text, at: before.AddMinutes(-1), inTalksBy: "rima"));
        Assert.Equal([hers.Hash, his.Hash], await ListSpokenInTalksAsync());

        await CheckAsync(ona, NewCheck(newer.Hash, isRight: true, chosenFor: _text, inTalksBy: "rima"));
        Assert.Equal([newer.Hash, his.Hash], await ListSpokenInTalksAsync());
    }

    private static async Task WaitUntilAsync(Func<bool> isDone)
    {
        for (var tries = 0; !isDone(); tries++)
        {
            Assert.True(tries < 200, "It never happened");
            await Task.Delay(25);
        }
    }

    private static Task<JsonElement> ReadCreditsAsync(Panel.Person person) =>
        person.Browser.GetFromJsonAsync<JsonElement>("/api/admin/recordings/credits");

    private static async Task<Made> SendAsync(Panel.Person person, Order order)
    {
        using var response = await person.Browser.PostAsJsonAsync("/api/admin/recordings", order);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<Made>())!;
    }

    private static async Task<Sound> MakeAsync(Panel.Person person, Order order) =>
        (await SendAsync(person, order)).Recording ?? throw new InvalidOperationException("It wasn't made");

    private Order NewOrder(string voice = "rima", string way = "alone", string? text = null, string? reads = null)
    {
        reads ??= $"{text ?? _text}.";
        return new Order(Guid.NewGuid(), text ?? _text, voice, way, reads, reads.Length);
    }

    private async Task ChooseAsync(Panel.Person person, string hash, string? text = null, string? inTalksBy = null)
    {
        using var response = await person.Browser.PutAsJsonAsync(
            "/api/admin/spoken", new { lineId = "w-kava", text = text ?? _text, hash, inTalksBy });
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private static object NewCheck(string hash, bool isRight, string? chosenFor = null, DateTimeOffset? at = null, string? inTalksBy = null) => new
    {
        id = Guid.NewGuid(),
        lineId = "w-kava",
        subject = "sound",
        hash,
        isRight,
        at = at ?? DateTimeOffset.UtcNow,
        chosenFor,
        inTalksBy,
    };

    private Task<long> CountChoicesAsync() => _released.Database.QueryAsync<long>(
        $"SELECT count(*) FROM admin.changes WHERE kind = 'RecordingChosen' AND subject = '{_text}'");

    private static async Task CheckAsync(Panel.Person person, params object[] checks)
    {
        using var response = await person.Browser.PostAsJsonAsync(
            "/api/admin/checks", new { by = person.Learner, checks, takenBack = Array.Empty<Guid>() });
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private async Task<List<string>> ListAsync(Panel.Person person, string? inTalksBy = null) =>
        [
            .. (await person.Browser.GetFromJsonAsync<List<JsonElement>>(
                $"/api/admin/recordings?text={_text}" + (inTalksBy is null ? "" : $"&inTalksBy={inTalksBy}")))!.Select(one =>
            {
                var recording = one.GetProperty("recording");
                var spoken = one.GetProperty("isSpoken").GetBoolean() ? " spoken" : "";
                return $"{recording.GetProperty("voice").GetString()} {recording.GetProperty("hash").GetString()}{spoken}";
            }),
        ];

    /// <summary>What learners get.</summary>
    private async Task<string?> FindSpokenAsync()
    {
        using var browser = _panel!.NewBrowser();
        return (await browser.GetFromJsonAsync<List<Sound>>("/api/recordings"))!
            .SingleOrDefault(recording => recording.Text == _text)?.Hash;
    }

    /// <summary>What learners get for talks, in the order of the voices.</summary>
    private async Task<List<string>> ListSpokenInTalksAsync()
    {
        using var browser = _panel!.NewBrowser();
        return [
            .. (await browser.GetFromJsonAsync<List<Sound>>("/api/recordings/talks"))!
                .Where(recording => recording.Text == _text).Select(recording => recording.Hash),
        ];
    }

    private sealed record Order(
        Guid Id, string Text, string Voice, string Way, string Reads, int Credits, string? Meaning = null);

    private sealed record Made(Sound? Recording, string? Problem, int Credits);

    private sealed record Sound(string Text, string Hash, string Voice, string Way, string? Says, string? Meaning);
}
