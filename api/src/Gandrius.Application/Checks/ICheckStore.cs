using Gandrius.Application.Recordings;

namespace Gandrius.Application.Checks;

/// <summary>Everything that was ever checked. Nothing is removed: taking a check back is noted beside it.</summary>
public interface ICheckStore
{
    /// <summary>
    /// Saves what isn't there yet, so the same request can come twice. A new recording that sounds right can be chosen
    /// with the same answer.
    /// </summary>
    /// <param name="checks">In the order in which they were made. One from a phone that was offline can be older than what's there.</param>
    /// <param name="takenBack">The ids of earlier checks. Only their own ones count.</param>
    /// <param name="chosenFor">
    /// By the id of a check, what plays its recording from then on. It stays as it is when someone has said that
    /// the recording is wrong since, or has chosen another one.
    /// </param>
    /// <param name="at">When they were taken back.</param>
    Task SaveAsync(
        Guid by,
        IReadOnlyList<Check> checks,
        IReadOnlyList<Guid> takenBack,
        IReadOnlyDictionary<Guid, SoundPlace> chosenFor,
        DateTimeOffset at,
        CancellationToken cancellationToken);

    /// <summary>The last check of each person for each text and each sound, without those they took back. The newest comes first.</summary>
    Task<IReadOnlyList<LatestCheck>> ListLatestAsync(CancellationToken cancellationToken);

    /// <summary>
    /// Every time that someone said a recording sounds wrong, also when it was found right since. Without those they took
    /// back. The newest comes first.
    /// </summary>
    Task<IReadOnlyList<Check>> ListWrongSoundsAsync(CancellationToken cancellationToken);
}

/// <param name="By">Whose account it was.</param>
/// <param name="Name">What the others call them. Null when their account was erased.</param>
public sealed record LatestCheck(Check Check, Guid By, string? Name);

public static class LatestChecks
{
    /// <summary>By the line and the hash of its text, the check that counts: the newest one, whoever made it.</summary>
    /// <param name="checks">The newest first.</param>
    public static IReadOnlyDictionary<(string LineId, string Hash), Check> OfTexts(this IEnumerable<LatestCheck> checks) =>
        checks.Select(latest => latest.Check)
            .Where(check => check.Subject == CheckSubject.Text)
            .DistinctBy(check => (check.LineId, check.Hash))
            .ToDictionary(check => (check.LineId, check.Hash));

    /// <summary>By the hash of the recording, the check that counts. Every line that plays it shares the check.</summary>
    /// <param name="checks">The newest first.</param>
    public static IReadOnlyDictionary<string, Check> OfSounds(this IEnumerable<LatestCheck> checks) =>
        checks.Select(latest => latest.Check)
            .Where(check => check.Subject == CheckSubject.Sound)
            .DistinctBy(check => check.Hash)
            .ToDictionary(check => check.Hash);
}
