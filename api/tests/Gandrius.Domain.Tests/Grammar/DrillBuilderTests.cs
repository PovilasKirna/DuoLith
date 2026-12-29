using System.Text;
using Gandrius.Domain.Grammar.Drills;

namespace Gandrius.Domain.Tests.Grammar;

public class DrillBuilderTests
{
    private readonly DrillBuilder _builder = new(TestData.Lexicon);

    [Fact]
    public void CutsTheWordsWhereTheEndingsBegin()
    {
        Drill drill = Build("Šuo yra prie {lova:gen}.", "prie");

        Assert.Equal("Šuo yra prie lov[os].", drill.Text);
        Assert.Equal("prie (by, next to) takes the genitive: lova becomes lovos.", drill.Tip);
        Assert.Equal(
            [new("a", "nominative"), new("os", "genitive"), new("ą", "accusative")],
            drill.Options.OrderBy(option => option.Ending, StringComparer.Ordinal));
    }

    [Fact]
    public void ShowsWholeWordsWhenTheyShareNoStem() =>
        Assert.Equal("Vakar jis [ėjo] namo.", Build("Vakar jis {eiti:pst.3} namo.", "vakar").Text);

    [Fact]
    public void CapitalisesAnAnswerThatStartsTheSentence() =>
        Assert.StartsWith("Ei[k]", Build("{^eiti:imp.2sg} namo!", "command").Text, StringComparison.Ordinal);

    [Theory]
    [InlineData("medis", "gen", "medis becomes medžio, and d turns into dž.")]
    [InlineData("katė", "gen.pl", "katės becomes kačių, and t turns into č.")]
    [InlineData("medis", "gen.pl", "medžiai becomes medžių.")]
    [InlineData("katė", "gen", "katė becomes katės.")]
    public void ExplainsWhenTheConsonantChanges(string noun, string form, string explanation) => Assert.Equal(
        $"nėra (there isn’t) takes the genitive: {explanation}",
        Build($"Čia nėra {{{noun}:{form}}}.", "nėra").Tip);

    [Fact]
    public void SaysSoWhenTheFormStaysTheSame() => Assert.Equal(
        "With patinka, the thing you like is the subject, so it stays in the nominative: katė doesn’t change.",
        Build("Man patinka {katė:nom}.", "patikti").Tip);

    [Fact]
    public void AfterASmallNumberOffersTheSingularAndOtherPlurals()
    {
        Drill drill = Build("Trys {katė:nom.pl}.", "many");

        Assert.Equal("After two to nine, use the plural: katė becomes katės.", drill.Tip);
        Assert.Equal(["accusative plural", "plural", "singular"], drill.Options.Select(option => option.Name).Order(StringComparer.Ordinal));
    }

    [Theory]
    [InlineData("Čia dvi mažos {katė:nom.pl}.", "many")]
    [InlineData("Čia dvidešimt dvi {katė:nom.pl}.", "many")]
    [InlineData("Kiek {katė:gen.pl} čia yra?", "lots")]
    [InlineData("Mama {eiti:prs.3} namo.", "person")]
    [InlineData("Aš žinau, kad vakar jis {eiti:pst.3} namo.", "vakar")]
    [InlineData("Vakar mama ir aš {eiti:pst.1pl} namo.", "vakar")]
    [InlineData("Vakar aš ir mama {eiti:pst.1pl} namo.", "vakar")]
    [InlineData("Vakar tu ir jis {eiti:pst.2pl} namo.", "vakar")]
    [InlineData("Vakar mama ir jis {eiti:pst.3} namo.", "vakar")]
    [InlineData("Vakar aš ir vėl {eiti:pst.1sg} namo.", "vakar")]
    [InlineData("Vakar aš atsikėliau ir {eiti:pst.1sg} namo.", "vakar")]
    [InlineData("Vakar jos brolis ir tu {eiti:pst.2pl} namo.", "vakar")]
    [InlineData("Jei turėčiau laiko, {eiti:cnd.1sg} namo.", "would")]
    public void AcceptsSentencesThatGiveAReasonForTheForm(string frame, string rule) => Build(frame, rule);

    [Fact]
    public void AcceptsLettersTypedWithSeparateAccents()
    {
        const string frame = "Šuo yra prieš {mokykla:acc}.";

        Drill composed = Build(frame, "prieš");
        Drill decomposed = Build(frame.Normalize(NormalizationForm.FormD), "prieš".Normalize(NormalizationForm.FormD));

        Assert.Equal((composed.Text, composed.Tip), (decomposed.Text, decomposed.Tip));
        Assert.Equal(composed.Options.AsEnumerable(), decomposed.Options.AsEnumerable());
    }

    private Drill Build(string frame, string rule)
    {
        var result = _builder.Build(new DrillTemplate("id", frame, rule, []));
        Assert.True(result.IsAccepted, result.Error?.Message);
        return result.Value;
    }
}
