using Gandrius.Application.Recordings;

namespace Gandrius.Infrastructure.Recordings;

/// <summary>One file in the store. It's never changed or removed, so an earlier one can always be chosen again.</summary>
internal sealed class StoredRecording
{
    public required string Hash { get; init; }

    public required string Text { get; init; }

    public required Voice Voice { get; init; }

    public required RecordingWay Way { get; init; }

    public int? Number { get; init; }

    public string? Says { get; init; }

    public string? Meaning { get; init; }

    public required DateTimeOffset AddedAt { get; init; }

    public static StoredRecording From(Recording recording, DateTimeOffset addedAt) => new()
    {
        Hash = recording.Hash,
        Text = recording.Text,
        Voice = recording.Voice,
        Way = recording.Way,
        Number = recording.Number,
        Says = recording.Says,
        Meaning = recording.Meaning,
        AddedAt = addedAt,
    };

    public Recording ToRecording() => new(Text, Hash, Voice, Way, Number, Says, Meaning);
}

/// <summary>Which recording a text plays now.</summary>
internal sealed class SpokenRow
{
    public required string Text { get; init; }

    public required string Hash { get; set; }
}
