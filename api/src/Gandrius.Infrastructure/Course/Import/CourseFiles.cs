using System.Text.RegularExpressions;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Verbs;
using YamlDotNet.Core;
using YamlDotNet.Serialization;
using YamlDotNet.Serialization.NamingConventions;

namespace Gandrius.Infrastructure.Course.Import;

/// <summary>Reads the course from course/ and rules/lexicon.yaml.</summary>
public static partial class CourseFiles
{
    private static readonly IDeserializer Yaml = new DeserializerBuilder()
        .WithNamingConvention(NullNamingConvention.Instance)
        .WithEnforceRequiredMembers()
        .WithEnforceNullability()
        .Build();

    /// <param name="root">The folder that holds course/ and rules/.</param>
    /// <exception cref="InvalidDataException">A file doesn't have the expected shape. The message names the file.</exception>
    public static CourseDraft Read(string root)
    {
        var folder = Path.Combine(root, "course");
        var sources = Load<Dictionary<string, object>>(Path.Combine(folder, "sources.yaml")).Keys.ToHashSet();
        List<Level> levels = [];
        List<Topic> topics = [];
        List<Line> lines = [];
        foreach (var module in Load<CourseFile>(Path.Combine(folder, "course.yaml")).Modules)
        {
            var file = Load<LevelFile>(Path.Combine(folder, module, "module.yaml"));
            var level = new Level(levels.Count + 1, file.Module.Translation);
            levels.Add(level);
            foreach (var (position, skill) in file.Skills.Index())
            {
                var path = Path.Combine(folder, module, "skills", skill);
                var topic = Load<TopicFile>(path);
                if (!IsKnownSource(topic.Skill.Source, sources))
                {
                    throw new InvalidDataException($"{path}: unknown source {topic.Skill.Source}");
                }

                topics.Add(ToTopic(topic, level.Number, position));
                lines.AddRange(ContentOf(topic, path).Select((line, i) => new Line(line.Id, topic.Skill.Id, i, line.Content)));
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

    private static IEnumerable<(string Id, LineContent Content)> ContentOf(TopicFile file, string path) =>
    [
        .. file.Words.Select(word => (word.Id, (LineContent)new Word(word.Word, word.Translation))),
        .. file.Phrases.Select(phrase => (
            phrase.Id,
            (LineContent)new Phrase(phrase.Phrase, phrase.Translation, phrase.Alternatives, phrase.Decoys))),
        .. file.Drills.Select(drill => (drill.Id, ToDrill(drill, path))),
    ];

    private static LineContent ToDrill(TopicFile.DrillEntry drill, string path) => drill switch
    {
        { Frame: { } frame, Rule: { } rule } => new FramedDrill(frame, drill.Translation, rule, drill.Avoid),
        { Phrase: { } text, Tip: { } tip } =>
            new WrittenDrill(text, drill.Translation, [.. drill.Options.Select(ToOption)], tip),
        _ => throw new InvalidDataException($"{path}: {drill.Id} needs Frame and Rule, or Phrase, Options and Tip"),
    };

    /// <summary>"žiai = plural", or only "š".</summary>
    private static DrillOption ToOption(string option) =>
        option.Split('=', 2, StringSplitOptions.TrimEntries) is [var text, var name]
            ? new DrillOption(text, name)
            : new DrillOption(option, null);

    private static CourseLexicon ReadLexicon(string path)
    {
        var file = Load<LexiconFile>(path);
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
            file.CheckedByHand);
    }

    // "kz1.3" is year 1, section 3 of programme "kz"; "p5.2" is section 2 of programme "p5".
    private static bool IsKnownSource(string source, HashSet<string> sources)
    {
        var programme = Section().Replace(source, "");
        return source == "intro" || sources.Contains(programme) || sources.Contains(programme.TrimEnd("0123456789".ToCharArray()));
    }

    private static T Load<T>(string path)
    {
        using var reader = File.OpenText(path);
        try
        {
            return Yaml.Deserialize<T>(reader);
        }
        catch (YamlException problem)
        {
            throw new InvalidDataException($"{path}: {problem.InnerException?.Message ?? problem.Message}", problem);
        }
    }

    [GeneratedRegex(@"\.\d+$")]
    private static partial Regex Section();
}
