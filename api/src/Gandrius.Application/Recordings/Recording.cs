namespace Gandrius.Application.Recordings;

/// <summary>A text read aloud. Another try is another recording, and the text plays the one that was chosen.</summary>
/// <param name="Text">As <see cref="SpokenText.KeyOf"/> writes it.</param>
/// <param name="Hash">Of the sound, and the name of its file.</param>
/// <param name="Number">Its place in voice/, for those that were made before there was a store.</param>
/// <param name="Says">What it says, when that's more than the text.</param>
/// <param name="Meaning">What that means in English.</param>
public sealed record Recording(
    string Text, string Hash, Voice Voice, RecordingWay Way, int? Number = null, string? Says = null, string? Meaning = null)
{
    /// <summary>Whether learners hear more than the text. In a talk, that could give away another line.</summary>
    public bool SaysMoreThanItsText() => Says is not null || Way == RecordingWay.Sentence;
}

/// <summary>How it was made. A single word that's read alone sounds wrong.</summary>
public enum RecordingWay
{
    Alone,

    /// <summary>Cut out of a list of about six words.</summary>
    List,

    /// <summary>Cut out from behind a sentence, as in "Čia yra kava. Kava."</summary>
    WordsBefore,

    /// <summary>Not cut out, so the learner hears the whole sentence.</summary>
    Sentence,
}
