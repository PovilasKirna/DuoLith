using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>What's different between two texts of a line, field by field.</summary>
public static class LineDifference
{
    public static IReadOnlyList<FieldChange> Between(LineContent? before, LineContent? after)
    {
        var (old, current) = (FieldsOf(before), FieldsOf(after));
        return
        [
            .. from field in Enum.GetValues<LineField>()
               let was = old.GetValueOrDefault(field)
               let now = current.GetValueOrDefault(field)
               where was != now
               select new FieldChange(field, was, now),
        ];
    }

    /// <summary>Its name too, because learners read it when they choose a wrong one.</summary>
    private static string InWords(DrillOption option) =>
        option.Name is { Length: > 0 } name ? $"{option.Text} ({name})" : option.Text;

    private static string InWords(TalkQuestion question)
    {
        var asked = question switch
        {
            ReplyQuestion reply => $"The reply to line {reply.ReplyTo}",
            MeaningQuestion meaning => $"{meaning.Question} {meaning.Answer}",
            _ => "",
        };
        return $"{asked} (not {string.Join(", ", question.Wrong)})";
    }

    private static Dictionary<LineField, string> FieldsOf(LineContent? content)
    {
        Dictionary<LineField, string> fields = content switch
        {
            Word word => new()
            {
                [LineField.Lithuanian] = word.Text,
                [LineField.Syllables] = word.Syllables ?? "",
            },
            Phrase phrase => new()
            {
                [LineField.Lithuanian] = phrase.Text,
                [LineField.Alternatives] = string.Join(" / ", phrase.Alternatives),
                [LineField.Decoys] = string.Join(", ", phrase.Decoys),
            },
            WrittenDrill drill => new()
            {
                [LineField.Lithuanian] = drill.Text,
                [LineField.Syllables] = drill.Syllables ?? "",
                [LineField.Options] = string.Join(", ", drill.Options.Select(InWords)),
                [LineField.Tip] = drill.Tip,
            },
            FramedDrill drill => new()
            {
                [LineField.Lithuanian] = drill.Frame,
                [LineField.Syllables] = drill.Syllables ?? "",
                [LineField.Rule] = drill.Rule,
                [LineField.Avoid] = string.Join(", ", drill.Avoid),
            },
            Table table => new()
            {
                [LineField.Lithuanian] = table.Text,
                [LineField.Form] = table.Form,
            },
            // Its forms say which time it is.
            FilledTable table => new()
            {
                [LineField.Lithuanian] = table.Text,
                [LineField.Forms] = string.Join(", ", table.Forms),
                [LineField.Decoys] = string.Join(", ", table.Decoys),
            },
            Pair pair => new()
            {
                [LineField.Lithuanian] = pair.Text,
                [LineField.Who] = pair.Who,
                [LineField.Whom] = pair.Whom,
            },
            FinishedPair pair => new()
            {
                [LineField.Lithuanian] = pair.Text,
                [LineField.Who] = pair.Who,
                [LineField.Whom] = pair.Whom,
                [LineField.Swapped] = pair.Swapped,
                [LineField.Tip] = pair.Tip,
            },
            Number number => new()
            {
                [LineField.Lithuanian] = number.Text,
                [LineField.Shows] = number.Shows,
            },
            FinishedNumber number => new()
            {
                [LineField.Lithuanian] = number.Text,
                [LineField.Shows] = number.Shows,
                [LineField.Decoys] = string.Join(", ", number.Decoys),
                [LineField.Tip] = number.Tip ?? "",
            },
            Talk talk => new()
            {
                // It shows where each line ends, because a sentence can move from one to the next.
                [LineField.Lithuanian] = string.Join(" / ", talk.Turns.Select(turn => turn.Text)),
                [LineField.People] = string.Join(", ", talk.People.Select(person => $"{person.Name} ({person.Voice})")),
                [LineField.Turns] = string.Join(" / ", talk.Turns.Select(turn => $"{turn.Who}: {turn.Translation}")),
                [LineField.Questions] = string.Join(" / ", talk.Questions.Select(InWords)),
            },
            _ => [],
        };
        if (content is not null)
        {
            fields[LineField.English] = content.Translation;
        }

        return fields.Where(field => field.Value.Length > 0).ToDictionary();
    }
}

/// <param name="Before">Null when there was nothing.</param>
/// <param name="After">Null when nothing is left.</param>
public sealed record FieldChange(LineField Field, string? Before, string? After);

public enum LineField
{
    Lithuanian,
    English,

    /// <summary>Of a word, or of the one that a drill asks for. The louder one is in capitals.</summary>
    Syllables,

    /// <summary>Other right answers.</summary>
    Alternatives,

    /// <summary>Wrong tiles.</summary>
    Decoys,
    Rule,
    Avoid,
    Options,
    Tip,

    /// <summary>The time that a table is about, as a code.</summary>
    Form,

    /// <summary>What stands in a finished table.</summary>
    Forms,

    /// <summary>The line of the word whose picture does something in a pair.</summary>
    Who,
    Whom,

    /// <summary>The wrong answer of a finished pair.</summary>
    Swapped,

    /// <summary>What a number means, in digits.</summary>
    Shows,

    /// <summary>Who talks, and in which voice.</summary>
    People,

    /// <summary>Who says what in a talk, in English. The Lithuanian is the one of the whole talk.</summary>
    Turns,

    /// <summary>About a talk, each with its answers.</summary>
    Questions,

    /// <summary>Whether the next release may have it.</summary>
    Ready,

    /// <summary>Of a topic, in Lithuanian.</summary>
    Name,

    /// <summary>What a topic teaches.</summary>
    Grammar,

    /// <summary>The level of a topic, and which one it comes after.</summary>
    Place,

    /// <summary>How many a topic has.</summary>
    Lessons,
}
