using System.Text.Json;
using System.Text.RegularExpressions;
using Gandrius.Application.Recordings;
using YamlDotNet.Serialization;

namespace Gandrius.Infrastructure.Recordings;

/// <summary>Reads course/recordings.yaml, course/recordings-by-voice.yaml and the sounds in voice/.</summary>
public static partial class RecordingList
{
    /// <param name="root">The folder that holds course/.</param>
    /// <exception cref="InvalidDataException">The file doesn't have the expected shape. The message says where.</exception>
    public static IReadOnlyList<Recording> Read(string root)
    {
        var path = Path.Combine(root, "course", "recordings.yaml");
        return [.. YamlFile.Read<Dictionary<string, Entry?>>(path).Select(entry => ToRecording(path, entry.Key, entry.Value))];
    }

    /// <summary>The ones for the lines of talks. There is no such file as long as nobody has chosen one.</summary>
    /// <param name="root">The folder that holds course/.</param>
    /// <exception cref="InvalidDataException">The file doesn't have the expected shape. The message says where.</exception>
    public static IReadOnlyList<Recording> ReadByVoice(string root)
    {
        var path = Path.Combine(root, "course", "recordings-by-voice.yaml");
        if (!File.Exists(path))
        {
            return [];
        }

        List<Recording> recordings =
        [
            .. YamlFile.Read<Dictionary<string, List<Entry?>?>>(path)
                .SelectMany(entry => (entry.Value ?? [null]).Select(one => ToRecording(path, entry.Key, one))),
        ];
        if (recordings.Find(recording => recording.SaysMoreThanItsText()) is { } longer)
        {
            throw Wrong(path, longer.Text, "says more than that, which could give away a line of a talk");
        }

        return recordings.GroupBy(recording => (recording.Text, recording.Voice)).FirstOrDefault(same => same.Count() > 1) is { } twice
            ? throw Wrong(path, twice.Key.Text, $"has two recordings by {NameOf(twice.Key.Voice)}")
            : recordings;
    }

    /// <param name="root">The folder that holds voice/.</param>
    /// <returns>Null when it isn't there, as for one that was made in the admin panel.</returns>
    public static RecordingFile? FindSound(string root, Recording recording)
    {
        var path = Path.Combine(root, "voice", NameOf(recording.Voice), $"{recording.Number:0000}.mp3");
        return recording.Number is not null && File.Exists(path) ? new RecordingFile(File.ReadAllBytes(path)) : null;
    }

    private static Recording ToRecording(string path, string text, Entry? entry) =>
        entry is null ? throw Wrong(path, text, "has no recording after it")
        : SpokenText.KeyOf(text) != text ? throw Wrong(path, text, $"should be written as \"{SpokenText.KeyOf(text)}\"")
        : !Hash().IsMatch(entry.Hash) ? throw Wrong(path, text, "needs the SHA-256 of its sound")
        : entry.Says is null != entry.Meaning is null ? throw Wrong(path, text, "needs both says and meaning, or neither")
        : new Recording(
            text,
            entry.Hash,
            Named<Voice>(path, text, entry.Voice),
            Named<RecordingWay>(path, text, entry.Way),
            entry.Number,
            entry.Says,
            entry.Meaning);

    private static T Named<T>(string path, string text, string name)
        where T : struct, Enum =>
        Enum.GetValues<T>().Cast<T?>().FirstOrDefault(value => NameOf(value!.Value) == name)
            ?? throw Wrong(path, text, $"has \"{name}\", which isn't one of {string.Join(", ", Enum.GetValues<T>().Select(NameOf))}");

    private static InvalidDataException Wrong(string path, string text, string problem) => new($"{path}: \"{text}\" {problem}");

    /// <summary>As in "words-before", which is also how the API writes it.</summary>
    private static string NameOf<T>(T value)
        where T : struct, Enum => JsonNamingPolicy.KebabCaseLower.ConvertName(value.ToString());

    [GeneratedRegex("^[0-9a-f]{64}$")]
    private static partial Regex Hash();

    private sealed class Entry
    {
        [YamlMember(Alias = "hash")]
        public required string Hash { get; init; }

        [YamlMember(Alias = "voice")]
        public required string Voice { get; init; }

        [YamlMember(Alias = "way")]
        public required string Way { get; init; }

        [YamlMember(Alias = "number")]
        public int? Number { get; init; }

        [YamlMember(Alias = "says")]
        public string? Says { get; init; }

        [YamlMember(Alias = "meaning")]
        public string? Meaning { get; init; }
    }
}
