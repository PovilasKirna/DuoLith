using YamlDotNet.Serialization;

namespace Gandrius.Infrastructure.Course.Import;

// The shape of the files in course/ and rules/lexicon.yaml. An unknown or missing key stops the import.
internal sealed class CourseFile
{
    [YamlMember(Alias = "Course")]
    public object? Description { get; init; }

    public required List<string> Modules { get; init; }
}

internal sealed class LevelFile
{
    public required LevelHeader Module { get; init; }

    public required List<string> Skills { get; init; }

    /// <summary>Colours and the cover belong to the old app. The new design has its own.</summary>
    internal sealed class LevelHeader
    {
        public required string Name { get; init; }

        public required string Translation { get; init; }

        public string? Colour { get; init; }

        public string? Shade { get; init; }

        public string? Cover { get; init; }
    }
}

internal sealed class TopicFile
{
    public required TopicHeader Skill { get; init; }

    [YamlMember(Alias = "New words")]
    public List<WordEntry> Words { get; init; } = [];

    public List<PhraseEntry> Phrases { get; init; } = [];

    public List<DrillEntry> Drills { get; init; } = [];

    public List<TableEntry> Tables { get; init; } = [];

    public List<PairEntry> Pairs { get; init; } = [];

    public List<NumberEntry> Numbers { get; init; } = [];

    public List<TalkEntry> Talks { get; init; } = [];

    public List<List<string>> Lessons { get; init; } = [];

    /// <summary>For each lesson, the phrases and talks that are only there to practise what it teaches.</summary>
    public List<List<string>> Practice { get; init; } = [];

    internal sealed class TopicHeader
    {
        public required string Id { get; init; }

        public required string Name { get; init; }

        public required string Translation { get; init; }

        public required string Grammar { get; init; }

        public required string Source { get; init; }
    }

    internal abstract class LineEntry
    {
        public required string Id { get; init; }

        public required string Translation { get; init; }

        /// <summary>It waits in the panel, and releases leave it out until this is gone.</summary>
        [YamlMember(Alias = "Not ready")]
        public bool IsHeld { get; init; }
    }

    internal sealed class WordEntry : LineEntry
    {
        public required string Word { get; init; }

        public string? Syllables { get; init; }
    }

    internal sealed class PhraseEntry : LineEntry
    {
        public required string Phrase { get; init; }

        [YamlMember(Alias = "Alternative versions")]
        public List<string> Alternatives { get; init; } = [];

        public List<string> Decoys { get; init; } = [];
    }

    internal sealed class TableEntry : LineEntry
    {
        public required string Word { get; init; }

        public required string Form { get; init; }
    }

    internal sealed class PairEntry : LineEntry
    {
        public required string Phrase { get; init; }

        public required string Who { get; init; }

        public required string Whom { get; init; }
    }

    internal sealed class NumberEntry : LineEntry
    {
        public required string Phrase { get; init; }

        public required string Shows { get; init; }
    }

    internal sealed class TalkEntry : LineEntry
    {
        public required List<PersonEntry> People { get; init; }

        public required List<TurnEntry> Turns { get; init; }

        public required List<QuestionEntry> Questions { get; init; }
    }

    internal sealed class PersonEntry
    {
        public required string Name { get; init; }

        public required string Voice { get; init; }
    }

    internal sealed class TurnEntry
    {
        public required string Who { get; init; }

        public required string Phrase { get; init; }

        public required string Translation { get; init; }
    }

    /// <summary>Either Question and Answer, or Reply to.</summary>
    internal sealed class QuestionEntry
    {
        public string? Question { get; init; }

        public string? Answer { get; init; }

        [YamlMember(Alias = "Reply to")]
        public int? ReplyTo { get; init; }

        public required List<string> Wrong { get; init; }
    }

    /// <summary>Either Frame and Rule, or Phrase, Options and Tip.</summary>
    internal sealed class DrillEntry : LineEntry
    {
        public string? Frame { get; init; }

        public string? Rule { get; init; }

        public List<string> Avoid { get; init; } = [];

        public string? Phrase { get; init; }

        public List<string> Options { get; init; } = [];

        public string? Tip { get; init; }

        public string? Syllables { get; init; }
    }
}

internal sealed class LexiconFile
{
    public required Dictionary<string, List<string>> Verbs { get; init; }

    public required Dictionary<string, string> Gender { get; init; }

    public required List<string> Adjectives { get; init; }

    [YamlMember(Alias = "Checked by hand")]
    public required List<string> CheckedByHand { get; init; }
}
