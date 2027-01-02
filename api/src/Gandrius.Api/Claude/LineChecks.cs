using Gandrius.Api.Admin;
using Gandrius.Application.Checks;
using Gandrius.Application.Course;
using Gandrius.Application.Recordings;

namespace Gandrius.Api.Claude;

/// <summary>Finds what people said about the lines. Who said it stays behind, because Claude doesn't need it.</summary>
internal sealed class ReadChecks(ICheckStore checks, IRecordingStore recordings, IRecordingChoices choices)
{
    public async Task<LineChecks> ExecuteAsync(IReadOnlyCollection<ComparedLine> lines, CancellationToken cancellationToken)
    {
        var latest = await checks.ListLatestAsync(cancellationToken);
        return new LineChecks(
            latest.OfTexts(), latest.OfSounds(), await LineSounds.ReadAsync(recordings, choices, lines, cancellationToken));
    }
}

/// <param name="Texts">By the line and the hash of its text.</param>
/// <param name="Sounds">By the hash of the recording.</param>
/// <param name="Played">What the panel shows too, so the two can't differ.</param>
internal sealed record LineChecks(
    IReadOnlyDictionary<(string LineId, string Hash), Check> Texts, IReadOnlyDictionary<string, Check> Sounds, LineSounds Played)
{
    public Check? OfText(ComparedLine line) => Texts.GetValueOrDefault((line.Written.Id, line.TextHash));

    /// <summary>
    /// About what learners hear. A talk is wrong as soon as one of its lines is, and only right when all of them are.
    /// </summary>
    public Check? OfSound(ComparedLine line)
    {
        // Also those without a voice, which are silent.
        var shown = line.ToLine(Played);
        var all = (shown.Talk?.Turns.Select(turn => turn.Recording) ?? [shown.Recording]).Select(OfSound).ToList();
        return all.Find(check => check is { IsRight: false }) ?? (all.Contains(null) ? null : all.FirstOrDefault());
    }

    public Check? OfSound(Recording? recording) => recording is null ? null : Sounds.GetValueOrDefault(recording.Hash);

    /// <summary>What can be heard of a line: its text, or each line of a talk.</summary>
    public IEnumerable<PlayedText> TextsOf(ComparedLine line)
    {
        var shown = line.ToLine(Played);
        return shown.Talk is null
            ? [new PlayedText(PlaceOf(shown.Lt), shown.Lt, shown.En, shown.Recording, shown.Newest)]
            // Without a voice there's something wrong with the talk, and get_topic says so.
            : shown.Talk.Turns.Where(turn => turn.Voice is not null).Select(turn =>
                new PlayedText(PlaceOf(turn.Lt, turn.Voice), turn.Lt, turn.En, turn.Recording, turn.Newest));
    }

    private static SoundPlace PlaceOf(string text, Voice? inTalksBy = null) => new(SpokenText.KeyOf(text), inTalksBy);
}

/// <param name="Recording">What learners hear. Null when it's silent.</param>
/// <param name="Newest">The last one that was made since. Null when there's none.</param>
internal sealed record PlayedText(SoundPlace Place, string Lt, string En, Recording? Recording, Recording? Newest);

internal static class CheckWords
{
    /// <returns>Null when nobody has said anything yet.</returns>
    public static string? InWords(this Check? check) => check is null ? null : check.IsRight ? "right" : "wrong";
}
