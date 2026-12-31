using Gandrius.Infrastructure.Admin;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Recordings;

internal static class SpokenTexts
{
    /// <summary>
    /// Lets the text play this recording from now on, and notes it in the history. Whoever calls it has locked
    /// <see cref="RecordingStore.SpokenLock"/>, and saves the changes.
    /// </summary>
    public static async Task LetSpeakAsync(
        this GandriusDbContext database, string text, string hash, Guid by, DateTimeOffset at, CancellationToken cancellationToken)
    {
        var spoken = await database.Spoken.SingleOrDefaultAsync(row => row.Text == text, cancellationToken);
        if (spoken?.Hash == hash)
        {
            return;
        }

        database.Add(StoredChange.OfRecording(at, by, text, spoken?.Hash, hash));
        if (spoken is null)
        {
            database.Add(new SpokenRow { Text = text, Hash = hash });
        }
        else
        {
            spoken.Hash = hash;
        }
    }
}
