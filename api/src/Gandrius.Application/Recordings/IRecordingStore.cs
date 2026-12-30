namespace Gandrius.Application.Recordings;

/// <summary>Knows which recordings there are, and which one each text plays. The sounds are in <see cref="IRecordingFiles"/>.</summary>
public interface IRecordingStore
{
    /// <returns>The recording that each text plays, in the order of the texts.</returns>
    Task<IReadOnlyList<Recording>> ListSpokenAsync(CancellationToken cancellationToken);

    /// <summary>Lets each text play its recording, unless it has one by now. That one stays.</summary>
    /// <returns>How many were added.</returns>
    Task<int> AddMissingAsync(
        IReadOnlyList<Recording> recordings, DateTimeOffset at, CancellationToken cancellationToken);
}
