using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Domain.Tests.Course;

public sealed class CourseIdTests
{
    public static TheoryData<LineContent, string> Lines => new()
    {
        { new Word("žąsis", "goose"), "4w-zasis" },
        { new Phrase("Kur yra stotis?", "Where is the station?", [], []), "4p-kur-yra-stotis" },
        { new WrittenDrill("Mėgstu sūr[į].", "I like cheese.", [], ""), "4d-megstu-suri" },
        { new FramedDrill("Nemėgstu {pienas:gen}.", "I don’t like milk.", "nemėgti", []), "4d-nemegstu-pienas" },
        { new Table("gerti", "to drink", "prs"), "4t-gerti-prs" },
        { new Pair("[Šunį] mato katė.", "The cat [sees] the dog.", "w-kate", "w-suo"), "4r-suni-mato-kate" },
        { new Number("Penkiolika eurų.", "Fifteen euros.", "15 €"), "4n-penkiolika-euru" },
        { Talks.AtTheCafe, "4s-at-the-cafe" },
        { new Word("…", "…"), "4w" },
    };

    [Theory]
    [MemberData(nameof(Lines))]
    public void AnIdSaysWhatTheLineIs(LineContent content, string id)
    {
        Assert.Equal(id, CourseId.ForLine(4, content, _ => false));
        Assert.True(CourseId.IsValid(id));
    }

    [Fact]
    public void ATakenIdGetsANumber() =>
        Assert.Equal("1w-kava-3", CourseId.ForLine(1, new Word("kava", "coffee"), id => id is "1w-kava" or "1w-kava-2"));

    [Theory]
    [InlineData("Mano gimtadienis", "mano-gimtadienis")]
    [InlineData("Skaičiai: 1–10", "skaiciai-1-10")]
    [InlineData("…", "tema")]
    [InlineData("Raidės", "raides-t2")]
    [InlineData("Namai", "namai-t2")]
    [InlineData("Raidės 2", "raides-2-t2")]
    [InlineData("Raidės R", "raides-r-t2")]
    [InlineData("Raidės ir garsai", "raides-ir-garsai")]
    public void ATopicGetsAnIdThatNoStepHas(string name, string id)
    {
        // The second lesson of "namai" would have the id of a topic.
        Assert.Equal(id, CourseId.ForTopic(name, ["raides", "namai-2"]));
        Assert.True(CourseId.IsValid(id));
    }

    [Fact]
    public void ALongLineGetsAShortId()
    {
        var id = CourseId.ForLine(1, new Phrase(string.Join(' ', Enumerable.Repeat("labas", 40)), "hello", [], []), _ => false);

        Assert.InRange(id.Length, 30, 50);
        Assert.True(CourseId.IsValid(id));
    }
}
