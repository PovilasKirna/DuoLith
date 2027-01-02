using Gandrius.Application.Recordings;
using Gandrius.Infrastructure.Admin;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Recordings;

internal static class SpokenTexts
{
    /// <summary>Those that can be played there. The same as <see cref="Recording.SaysMoreThanItsText"/>, for the database.</summary>
    public static IQueryable<StoredRecording> RecordingsFor(this GandriusDbContext database, SoundPlace place)
    {
        var all = database.Recordings.Where(row => row.Text == place.Text);
        return place.InTalksBy is { } voice
            ? all.Where(row => row.Voice == voice && row.Says == null && row.Way != RecordingWay.Sentence)
            : all;
    }

    /// <returns>The hash of what is played there now. Null when it's silent.</returns>
    public static async Task<string?> FindPlayedAsync(
        this GandriusDbContext database, SoundPlace place, CancellationToken cancellationToken)
    {
        var chosen = place.InTalksBy is { } voice
            ? await database.SpokenByVoice
                .Where(row => row.Text == place.Text && row.Voice == voice).Select(row => row.Hash)
                .SingleOrDefaultAsync(cancellationToken)
            : null;

        // A talk plays what the text plays everywhere else, if that's the right voice.
        return chosen ?? await database.RecordingsFor(place)
            .Where(recording => database.Spoken.Any(row => row.Text == place.Text && row.Hash == recording.Hash))
            .Select(recording => recording.Hash)
            .SingleOrDefaultAsync(cancellationToken);
    }

    /// <summary>
    /// Plays this recording there from now on, and notes it in the history. Whoever calls it has locked
    /// <see cref="RecordingStore.SpokenLock"/>, and saves the changes.
    /// </summary>
    public static async Task LetSpeakAsync(
        this GandriusDbContext database, SoundPlace place, string hash, Guid by, DateTimeOffset at, CancellationToken cancellationToken)
    {
        var played = await database.FindPlayedAsync(place, cancellationToken);
        if (played == hash)
        {
            return;
        }

        database.Add(StoredChange.OfRecording(at, by, place, played, hash));
        if (place.InTalksBy is { } voice)
        {
            if (await database.SpokenByVoice.FindAsync([place.Text, voice], cancellationToken) is { } inTalks)
            {
                inTalks.Hash = hash;
            }
            else
            {
                database.Add(new SpokenByVoiceRow { Text = place.Text, Voice = voice, Hash = hash });
            }
        }
        else if (await database.Spoken.FindAsync([place.Text], cancellationToken) is { } spoken)
        {
            spoken.Hash = hash;
        }
        else
        {
            database.Add(new SpokenRow { Text = place.Text, Hash = hash });
        }
    }
}
