using System.Text.RegularExpressions;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Verbs;

namespace Gandrius.Infrastructure.Course.Import;

/// <summary>Reads the course from course/ and rules/lexicon.yaml.</summary>
public static partial class CourseFiles
{
    /// <param name="root">The folder that holds course/ and rules/.</param>
    /// <exception cref="InvalidDataException">A file doesn't have the expected shape. The message names the file.</exception>
    public static CourseDraft Read(string root)
    {
        var folder = Path.Combine(root, "course");
        var sources = YamlFile.Read<Dictionary<string, object>>(Path.Combine(folder, "sources.yaml")).Keys.ToHashSet();
        List<Level> levels = [];
        List<Topic> topics = [];
        List<Line> lines = [];
        foreach (var module in YamlFile.Read<CourseFile>(Path.Combine(folder, "course.yaml")).Modules)
        {
            var file = YamlFile.Read<LevelFile>(Path.Combine(folder, module, "module.yaml"));
            var level = new Level(levels.Count + 1, file.Module.Translation);
            levels.Add(level);
            foreach (var (position, skill) in file.Skills.Index())
            {
                var path = Path.Combine(folder, module, "skills", skill);
                var topic = YamlFile.Read<TopicFile>(path);
                if (!IsKnownSource(topic.Skill.Source, sources))
                {
                    throw new InvalidDataException($"{path}: unknown source {topic.Skill.Source}");
                }

                topics.Add(ToTopic(topic, level.Number, position));
                lines.AddRange(ContentOf(topic, path).Select((line, i) => ToLine(line.Entry, line.Content, topic.Skill.Id, i)));
            }
        }

        return new CourseDraft(levels, topics, lines, ReadLexicon(Path.Combine(root, "rules", "lexicon.yaml")));
    }

    private static Topic ToTopic(TopicFile file, int level, int position) => new(
        file.Skill.Id,
        level,
        position,
        new TopicDescription(file.Skill.Name, file.Skill.Translation, file.Skill.Grammar, file.Skill.Source),
        file.Lessons,
        file.Practice);

    private static Line ToLine(TopicFile.LineEntry entry, LineContent content, string topicId, int position)
    {
        var line = new Line(entry.Id, topicId, position, content);
        line.Hold(entry.IsHeld);
        return line;
    }

    private static IEnumerable<(TopicFile.LineEntry Entry, LineContent Content)> ContentOf(TopicFile file, string path) =>
    [
        .. file.Words.Select(word => ((TopicFile.LineEntry)word, (LineContent)new Word(word.Word, word.Translation, word.Syllables))),
        .. file.Phrases.Select(phrase => (
            (TopicFile.LineEntry)phrase,
            (LineContent)new Phrase(phrase.Phrase, phrase.Translation, phrase.Alternatives, phrase.Decoys))),
        .. file.Drills.Select(drill => ((TopicFile.LineEntry)drill, ToDrill(drill, path))),
        .. file.Tables.Select(table => ((TopicFile.LineEntry)table, (LineContent)new Table(table.Word, table.Translation, table.Form))),
        .. file.Pairs.Select(pair => ((TopicFile.LineEntry)pair, (LineContent)new Pair(pair.Phrase, pair.Translation, pair.Who, pair.Whom))),
        .. file.Numbers.Select(number => ((TopicFile.LineEntry)number, (LineContent)new Number(number.Phrase, number.Translation, number.Shows))),
        .. file.Talks.Select(talk => ((TopicFile.LineEntry)talk, (LineContent)ToTalk(talk, path))),
    ];

    private static LineContent ToDrill(TopicFile.DrillEntry drill, string path) => drill switch
    {
        { Frame: { } frame, Rule: { } rule } => new FramedDrill(frame, drill.Translation, rule, drill.Avoid, drill.Syllables),
        { Phrase: { } text, Tip: { } tip } =>
            new WrittenDrill(text, drill.Translation, [.. drill.Options.Select(ToOption)], tip, drill.Syllables),
        _ => throw new InvalidDataException($"{path}: {drill.Id} needs Frame and Rule, or Phrase, Options and Tip"),
    };

    private static Talk ToTalk(TopicFile.TalkEntry talk, string path) => new Talk(
        talk.Translation,
        [.. talk.People.Select(person => new TalkPerson(person.Name, person.Voice))],
        [.. talk.Turns.Select(turn => new TalkTurn(turn.Who, turn.Phrase, turn.Translation))],
        [
            .. talk.Questions.Select(asked => asked switch
            {
                { ReplyTo: { } line, Question: null, Answer: null } => (TalkQuestion)new ReplyQuestion(line, asked.Wrong),
                { ReplyTo: null, Question: { } question, Answer: { } answer } => new MeaningQuestion(question, answer, asked.Wrong),
                _ => throw new InvalidDataException($"{path}: each question of {talk.Id} needs Question and Answer, or Reply to"),
            }),
        ]);

    /// <summary>"žiai = plural", or only "š".</summary>
    private static DrillOption ToOption(string option) =>
        option.Split('=', 2, StringSplitOptions.TrimEntries) is [var text, var name]
            ? new DrillOption(text, name)
            : new DrillOption(option, null);

    private static CourseLexicon ReadLexicon(string path)
    {
        var file = YamlFile.Read<LexiconFile>(path);
        return new CourseLexicon(
            [
                .. file.Verbs.Select(verb => verb.Value is [var present, var past]
                    ? new PrincipalParts(verb.Key, present, past)
                    : throw new InvalidDataException($"{path}: {verb.Key} needs its present and past forms")),
            ],
            file.Gender.ToDictionary(noun => noun.Key, noun => noun.Value switch
            {
                "m" => Gender.Masculine,
                "f" => Gender.Feminine,
                _ => throw new InvalidDataException($"{path}: {noun.Key} needs the gender m or f"),
            }),
            file.CheckedByHand,
            file.Adjectives);
    }

    // "kz1.3" is year 1, section 3 of programme "kz"; "p5.2" is section 2 of programme "p5".
    private static bool IsKnownSource(string source, HashSet<string> sources)
    {
        var programme = Section().Replace(source, "");
        return source == "intro" || sources.Contains(programme) || sources.Contains(programme.TrimEnd("0123456789".ToCharArray()));
    }

    [GeneratedRegex(@"\.\d+$")]
    private static partial Regex Section();
}
