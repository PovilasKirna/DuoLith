namespace Gandrius.Application.Recordings;

/// <summary>
/// Gives each text without a recording the one from a list, such as course/recordings.yaml. A text that has one keeps it,
/// because someone may have chosen it.
/// </summary>
public sealed class ImportRecordings(IRecordingStore recordings, IRecordingFiles files, TimeProvider clock)
{
    /// <summary>The store takes 900 files a minute on the free plan. This stays well below that.</summary>
    private const int FilesPerSecond = 10;

    /// <param name="findSound">The sound of a recording, or null when it isn't on this computer.</param>
    /// <exception cref="RecordingNotSavedException">Nothing was added. Doing it again goes on where this stopped.</exception>
    public async Task<ImportedRecordings> ExecuteAsync(
        IReadOnlyList<Recording> list, Func<Recording, RecordingFile?> findSound, CancellationToken cancellationToken)
    {
        var known = (await recordings.ListSpokenAsync(cancellationToken)).Select(recording => recording.Text).ToHashSet();
        var missing = list.Where(recording => !known.Contains(recording.Text)).ToList();
        if (missing.Count == 0)
        {
            return new ImportedRecordings(0, 0);
        }

        // The files go first, so that no text ever plays one that isn't there.
        var saved = files.CanSave ? await SaveAsync(missing, findSound, cancellationToken) : 0;
        return new ImportedRecordings(
            await recordings.AddMissingAsync(missing, clock.GetUtcNow(), cancellationToken), saved);
    }

    private async Task<int> SaveAsync(
        List<Recording> missing, Func<Recording, RecordingFile?> findSound, CancellationToken cancellationToken)
    {
        // The test site and the live site share the store, and each upload counts.
        var stored = await files.ListAsync(cancellationToken);
        var wanted = missing.Where(recording => !stored.Contains(recording.Hash)).ToList();
        foreach (var (number, some) in wanted.Chunk(FilesPerSecond).Index())
        {
            if (number > 0)
            {
                await Task.Delay(TimeSpan.FromSeconds(1), clock, cancellationToken);
            }

            await Task.WhenAll(some.Select(recording => files.SaveAsync(SoundOf(recording), cancellationToken)));
        }

        return wanted.Count;

        RecordingFile SoundOf(Recording recording)
        {
            var file = findSound(recording)
                ?? throw new RecordingNotSavedException(recording.Hash, $"The sound of \"{recording.Text}\" is missing");
            return file.Hash == recording.Hash
                ? file
                : throw new RecordingNotSavedException(recording.Hash, $"The sound of \"{recording.Text}\" is another one");
        }
    }
}

/// <param name="Added">Texts that had no recording before.</param>
/// <param name="Saved">Files that the store didn't have.</param>
public sealed record ImportedRecordings(int Added, int Saved);
