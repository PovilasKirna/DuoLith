using System.Text.Json;
using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Drills;
using Gandrius.Domain.Grammar.Verbs;
using YamlDotNet.Serialization;
using YamlDotNet.Serialization.NamingConventions;

namespace Gandrius.Domain.Tests.Grammar;

/// <summary>Reads the course, the lexicon and the expected results from the files copied next to the tests.</summary>
internal static class TestData
{
    private static readonly IDeserializer Yaml = new DeserializerBuilder()
        .WithNamingConvention(PascalCaseNamingConvention.Instance)
        .IgnoreUnmatchedProperties()
        .Build();

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static Lexicon Lexicon { get; } = ReadLexicon();

    public static IEnumerable<string> ReadLines(string file) => File.ReadLines(PathTo(file));

    /// <summary>Every drill in the course that the rules work out, in course order.</summary>
    public static IEnumerable<DrillTemplate> ReadCourseDrills() =>
        from level in Read<CourseFile>("course/course.yaml").Modules
        from skill in Read<ModuleFile>($"course/{level}/module.yaml").Skills
        from drill in Read<SkillFile>($"course/{level}/skills/{skill}").Drills ?? []
        where drill.Frame is not null
        select ToTemplate(drill.Id, drill.Frame!, drill.Rule!, drill.Avoid ?? []);

    public static IReadOnlyList<GoldenDrill> ReadGoldenDrills() =>
        JsonSerializer.Deserialize<GoldenDrill[]>(File.ReadAllText(PathTo("drills.json")), Json)!;

    public static DrillTemplate ToTemplate(string id, string frame, string rule, IEnumerable<string> avoid) =>
        new(id, frame, rule, [.. avoid.Select(code => GrammarCodes.ParseCase(code)!.Value)]);

    private static Lexicon ReadLexicon()
    {
        LexiconFile file = Read<LexiconFile>("lexicon.yaml");
        return new Lexicon(
            file.Verbs.Select(verb => new PrincipalParts(verb.Key, verb.Value[0], verb.Value[1])),
            file.Gender.ToDictionary(noun => noun.Key, noun => noun.Value is "m" ? Gender.Masculine : Gender.Feminine));
    }

    private static T Read<T>(string file) => Yaml.Deserialize<T>(File.ReadAllText(PathTo(file)));

    private static string PathTo(string file) => Path.Combine(AppContext.BaseDirectory, "Data", file);

    private sealed class LexiconFile
    {
        public Dictionary<string, string[]> Verbs { get; init; } = [];

        public Dictionary<string, string> Gender { get; init; } = [];
    }

    private sealed class CourseFile
    {
        public string[] Modules { get; init; } = [];
    }

    private sealed class ModuleFile
    {
        public string[] Skills { get; init; } = [];
    }

    private sealed class SkillFile
    {
        public DrillEntry[]? Drills { get; init; }
    }

    private sealed class DrillEntry
    {
        public string Id { get; init; } = string.Empty;

        public string? Frame { get; init; }

        public string? Rule { get; init; }

        public string[]? Avoid { get; init; }
    }
}

/// <summary>A drill as the JavaScript built it. <paramref name="Options"/> has the format of the app: "os = genitive, a = nominative".</summary>
internal sealed record GoldenDrill(string Id, string Frame, string Rule, string[] Avoid, string Text, string Options, string Tip)
{
    public DrillTemplate Template => TestData.ToTemplate(Id, Frame, Rule, Avoid);
}
