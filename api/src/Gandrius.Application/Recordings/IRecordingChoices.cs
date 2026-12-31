namespace Gandrius.Application.Recordings;

/// <summary>All recordings of a text, and choosing the one that learners hear.</summary>
public interface IRecordingChoices
{
    /// <returns>Every recording of a text, the newest first.</returns>
    /// <param name="text">As <see cref="SpokenText.KeyOf"/> writes it.</param>
    Task<IReadOnlyList<KeptRecording>> ListAsync(string text, CancellationToken cancellationToken);

    /// <returns>For each text, the recordings that are newer than the one it plays. Only texts that have some.</returns>
    Task<IReadOnlyDictionary<string, NewRecordings>> FindNewAsync(CancellationToken cancellationToken);

    /// <summary>
    /// Lets the text play this recording from now on, and notes it in the history. Whoever chooses one has heard it, so it
    /// counts as right unless someone has said something about it already.
    /// </summary>
    /// <param name="lineId">The line on the screen, for the check.</param>
    /// <returns>False when the text has no such recording.</returns>
    Task<bool> ChooseAsync(
        string text, string hash, string lineId, Guid by, DateTimeOffset at, CancellationToken cancellationToken);
}

/// <summary>Those that nobody has chosen, since the one that the text plays.</summary>
public sealed record NewRecordings(int Count, Recording Newest);

/// <param name="AddedAt">When it was made, or for the first ones, when they came into the database.</param>
/// <param name="IsSpoken">Whether the text plays it now.</param>
public sealed record KeptRecording(Recording Recording, DateTimeOffset AddedAt, bool IsSpoken);
