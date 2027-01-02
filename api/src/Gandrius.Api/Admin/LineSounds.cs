using Gandrius.Application.Course;
using Gandrius.Application.Recordings;
using Gandrius.Domain.Course;

namespace Gandrius.Api.Admin;

/// <summary>What the lines play now, and what there is to choose from.</summary>
/// <param name="Spoken">By the text.</param>
/// <param name="NewOnes">By the text.</param>
/// <param name="InTalks">Everything that the lines of talks can play, the newest first.</param>
internal sealed record LineSounds(
    IReadOnlyDictionary<string, Recording> Spoken,
    IReadOnlyDictionary<string, NewRecordings> NewOnes,
    ILookup<SoundPlace, KeptRecording> InTalks)
{
    public static async Task<LineSounds> ReadAsync(
        IRecordingStore recordings, IRecordingChoices choices, IEnumerable<ComparedLine> lines, CancellationToken cancellationToken)
    {
        var texts = lines.Select(line => line.Written.Content).OfType<Talk>()
            .SelectMany(talk => talk.Turns).Select(turn => SpokenText.KeyOf(turn.Text)).Distinct().ToList();
        return new LineSounds(
            (await recordings.ListSpokenAsync(cancellationToken)).ToDictionary(recording => recording.Text),
            await choices.FindNewAsync(cancellationToken),
            await choices.ListInTalksAsync(texts, cancellationToken));
    }

    /// <summary>Each line of a talk, with what it plays.</summary>
    public IReadOnlyList<AdminTurn> OfTurns(Talk talk) =>
    [
        .. talk.Turns.Select(turn =>
        {
            var name = talk.People.FirstOrDefault(person => person.Name == turn.Who)?.Voice;
            Voice? voice = Enum.TryParse<Voice>(name, ignoreCase: true, out var known) && Enum.IsDefined(known) ? known : null;
            var kept = voice is null ? [] : InTalks[new SoundPlace(SpokenText.KeyOf(turn.Text), voice)].ToList();
            var played = kept.Find(one => one.IsSpoken);
            var newOnes = played is null ? kept : kept.FindAll(one => one.AddedAt > played.AddedAt);
            return new AdminTurn(
                turn.Who, turn.Text, turn.Translation, voice, played?.Recording, newOnes.Count, newOnes.FirstOrDefault()?.Recording);
        }),
    ];
}
