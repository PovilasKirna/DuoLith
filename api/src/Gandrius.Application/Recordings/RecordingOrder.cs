using System.Text;
using System.Text.RegularExpressions;

namespace Gandrius.Application.Recordings;

/// <summary>One press of "Make a new one". Pressing it is a yes to the price.</summary>
public sealed partial record RecordingOrder
{
    /// <summary>A line of the course has about 20 letters, and the longest one 60.</summary>
    public const int MaxLength = 200;

    private RecordingOrder(Guid id, string text, Voice voice, RecordingWay way, string reads, string? meaning) =>
        (Id, Text, Voice, Way, Reads, Meaning) = (id, text, voice, way, reads, meaning);

    /// <summary>From the browser, so that sending it twice pays once.</summary>
    public Guid Id { get; }

    /// <summary>As <see cref="SpokenText.KeyOf"/> writes it.</summary>
    public string Text { get; }

    public Voice Voice { get; }

    public RecordingWay Way { get; }

    /// <summary>What the voice reads, such as "Čia yra kava. Kava."</summary>
    public string Reads { get; }

    /// <summary>What it means in English, when learners hear more than the text.</summary>
    public string? Meaning { get; }

    /// <summary>ElevenLabs takes one for each letter, with spaces.</summary>
    public int Credits => Reads.Length;

    /// <summary>How many the voice reads. Between them it makes a pause.</summary>
    public int Sentences => SentencesOf(Reads).Length;

    /// <returns>Null when what's read doesn't fit the text and the way, because that would be paid for nothing.</returns>
    public static RecordingOrder? Read(
        Guid id, string text, Voice voice, RecordingWay way, string reads, string? meaning = null)
    {
        var key = SpokenText.KeyOf(text);
        reads = reads.Normalize(NormalizationForm.FormC).Trim();
        meaning = way is RecordingWay.Sentence ? meaning?.Trim() : null;

        // ElevenLabs takes what's in brackets as directions, such as [whispers].
        if (id == Guid.Empty || key.Length == 0 || reads.Length > MaxLength || meaning?.Length > MaxLength
            || NotRead().IsMatch(reads) || (meaning is not null && NotRead().IsMatch(meaning)))
        {
            return null;
        }

        var fits = way switch
        {
            RecordingWay.Alone => SpokenText.KeyOf(reads) == key,
            RecordingWay.WordsBefore =>
                SentencesOf(reads) is { Length: > 1 } sentences && SpokenText.KeyOf(sentences[^1]) == key,
            RecordingWay.Sentence => !string.IsNullOrEmpty(meaning) && SpokenText.KeyOf(reads) != key
                && $" {SpokenText.KeyOf(reads)} ".Contains($" {key} ", StringComparison.Ordinal),

            // Cutting six words apart is only in the tool, for the first recordings.
            _ => false,
        };
        return fits ? new RecordingOrder(id, key, voice, way, reads, meaning) : null;
    }

    /// <summary>The recording that came out of it.</summary>
    public Recording ToRecording(string hash) =>
        Way is RecordingWay.Sentence
            ? new Recording(Text, hash, Voice, Way, Says: Reads, Meaning: Meaning)
            : new Recording(Text, hash, Voice, Way);

    private static string[] SentencesOf(string reads) =>
        [.. SentenceEnd().Split(reads).Where(sentence => SpokenText.KeyOf(sentence).Length > 0)];

    [GeneratedRegex(@"[\[\]<>{}]|\p{C}")]
    private static partial Regex NotRead();

    [GeneratedRegex(@"(?<=[.!?…])\s+")]
    private static partial Regex SentenceEnd();
}
