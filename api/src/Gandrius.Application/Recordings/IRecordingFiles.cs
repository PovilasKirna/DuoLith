namespace Gandrius.Application.Recordings;

/// <summary>Where the sounds are kept. Browsers get them at /recordings/{hash}.mp3, without the API.</summary>
public interface IRecordingFiles
{
    /// <summary>False without a key for the store, as on a developer's computer.</summary>
    bool CanSave { get; }

    /// <returns>The hashes of all files.</returns>
    /// <exception cref="RecordingsNotListedException">The store refused, or didn't answer.</exception>
    Task<IReadOnlySet<string>> ListAsync(CancellationToken cancellationToken);

    /// <summary>Saving the same file again changes nothing.</summary>
    /// <exception cref="RecordingNotSavedException">The store refused it, or didn't answer.</exception>
    Task SaveAsync(RecordingFile file, CancellationToken cancellationToken);
}
