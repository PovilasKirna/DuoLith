using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Verbs;
using Gandrius.Infrastructure.Grammar;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Course;

/// <summary>What the page of a word shows, with the real grammar rules.</summary>
public sealed class WordPagesTests
{
    private static readonly GrammarRulesAdapter Grammar = new(new LithuanianDictionary());

    [Theory]
    [InlineData("sodas", "Masculine sodo/sodų")]
    [InlineData("oro uostas", "Masculine oro uosto/oro uostų")]
    [InlineData("batai", "Masculine -/batų")]
    [InlineData("varžybos", "Feminine -/varžybų")]
    [InlineData("Kalėdos", "Feminine -/Kalėdų")]
    [InlineData("Lietuva", "Feminine Lietuvos/-")]
    [InlineData("dėdė", "Masculine dėdės/dėdžių")]
    [InlineData("senas", "Masculine seno/senų, Feminine senos/senų")]
    [InlineData("raudona", "Feminine raudonos/raudonų, Masculine raudono/raudonų")]
    [InlineData("drąsus", "Masculine drąsaus/drąsių, Feminine drąsios/drąsių")]
    [InlineData("drąsi", "Feminine drąsios/drąsių, Masculine drąsaus/drąsių")]
    [InlineData("ačiū", "")]
    public void AWordHasItsForms(string word, string genitives) => Assert.Equal(
        genitives,
        string.Join(", ", PageOf(word).Forms.Select(forms =>
            $"{forms.Gender} {forms.One?.Genitive ?? "-"}/{forms.Many?.Genitive ?? "-"}")));

    [Theory]
    [InlineData("miegas", "Miego metas.", "miego")]
    [InlineData("oras", "Oras gražus.", "oras")]
    [InlineData("oro uostas", "Esu oro uoste.", "oro uoste")]
    [InlineData("senas", "Matau seną pilį.", "seną")]
    [InlineData("senas", "Senai jo laukiu.", null)] // For a long time
    [InlineData("senas", "Senai nemačiau senos pilies.", "senos")]
    [InlineData("miegas", "Aš miegu.", null)] // I sleep
    [InlineData("oras", "Noras yra.", null)]
    [InlineData("gydytoja", "Skambinu gydytojai.", null)] // Or several men
    [InlineData("gydytoja", "Skambinu gydytojoms.", "gydytojoms")]
    public void OnlyALineThatSurelySaysItIsOnThePage(string word, string sentence, string? form) =>
        Assert.Equal(form is null ? [] : [new WordUse("p-1", form)], PageOf(word, sentence).Uses);

    private static WordDetails PageOf(string word, string sentence = "")
    {
        var lines = new[] { word, "gydytojas" }.Distinct()
            .Select((text, i) => new Line($"w-{i + 1}", "maistas", i, new Word(text, "")))
            .Append(new Line("p-1", "maistas", 9, new Phrase(sentence, "", [], [])));
        var lexicon = new CourseLexicon(
            [new PrincipalParts("miegoti", "miega", "miegojo")],
            new Dictionary<string, Gender> { ["dėdė"] = Gender.Masculine },
            [],
            ["senas", "raudonas", "drąsus"]);
        var (course, problems, _) = new CourseChecker(Grammar).Check(new CourseDraft(
            [new Level(1, "One")],
            [new Topic("maistas", 1, 0, new TopicDescription("", "", "", ""), [["w-1", "p-1"]], [])],
            [.. lines],
            lexicon));

        Assert.Empty(problems);
        return course!.FindLine("w-1")!.Word!;
    }
}
