namespace Gandrius.Application.Checks;

/// <summary>Everything that was ever checked. Nothing is removed: taking a check back is noted beside it.</summary>
public interface ICheckStore
{
    /// <summary>Saves what isn't there yet, so the same request can come twice.</summary>
    /// <param name="checks">In the order in which they were made. One from a phone that was offline can be older than what's there.</param>
    /// <param name="takenBack">The ids of earlier checks. Only their own ones count.</param>
    /// <param name="at">When they were taken back.</param>
    Task SaveAsync(
        Guid by,
        IReadOnlyList<Check> checks,
        IReadOnlyList<Guid> takenBack,
        DateTimeOffset at,
        CancellationToken cancellationToken);

    /// <summary>The last check of each person for each text and each sound, without those they took back. The newest comes first.</summary>
    Task<IReadOnlyList<LatestCheck>> ListLatestAsync(CancellationToken cancellationToken);
}

/// <param name="By">Whose account it was.</param>
/// <param name="Name">What the others call them. Null when their account was erased.</param>
public sealed record LatestCheck(Check Check, Guid By, string? Name);
