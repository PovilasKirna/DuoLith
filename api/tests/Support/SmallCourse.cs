using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Verbs;

namespace Gandrius.Tests.Support;

/// <summary>One topic with a line of every sort, and one topic that has no lessons yet.</summary>
internal static class SmallCourse
{
    public static CourseDraft Create(params Line[] extraLines) => new(
        [new Level(1, "First words")],
        [
            new Topic(
                "maistas",
                1,
                0,
                new TopicDescription("Maistas", "Food", "be + genitive", "kz1.7"),
                [["w-kava", "p-skanu"], ["d-kava", "d-be-cukraus"]],
                []),
            new Topic("planas", 1, 1, new TopicDescription("Planas", "Plan", "", "intro"), [], []),
        ],
        [
            new Line("w-kava", "maistas", 0, new Word("kava", "coffee")),
            new Line("p-skanu", "maistas", 1, new Phrase("Labai skanu!", "Very tasty!", ["Skanu!"], ["kava"])),
            new Line("d-kava", "maistas", 2, new WrittenDrill(
                "kav[a]", "coffee", [new DrillOption("a", null), new DrillOption("ą", null)], "Most feminine nouns end in -a.")),
            new Line("d-be-cukraus", "maistas", 3, new FramedDrill(
                "Kava be {cukrus:gen}.", "Coffee without sugar.", "be", ["dat"])),
            .. extraLines,
        ],
        new CourseLexicon(
            [new PrincipalParts("gerti", "geria", "gėrė")],
            new Dictionary<string, Gender> { ["dėdė"] = Gender.Masculine },
            ["skanu"]));
}
