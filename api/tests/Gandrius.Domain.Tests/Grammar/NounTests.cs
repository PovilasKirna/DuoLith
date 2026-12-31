using System.Text;
using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Nouns;

namespace Gandrius.Domain.Tests.Grammar;

public class NounTests
{
    [Theory]
    [InlineData("vyras", "vyras vyro vyrui vyrą vyru vyre vyre", "vyrai vyrų vyrams vyrus vyrais vyruose vyrai")]
    [InlineData("svečias", "svečias svečio svečiui svečią svečiu svetyje svety", "svečiai svečių svečiams svečius svečiais svečiuose svečiai")]
    [InlineData("medis", "medis medžio medžiui medį medžiu medyje medi", "medžiai medžių medžiams medžius medžiais medžiuose medžiai")]
    [InlineData("sūnus", "sūnus sūnaus sūnui sūnų sūnumi sūnuje sūnau", "sūnūs sūnų sūnums sūnus sūnumis sūnuose sūnūs")]
    [InlineData("mama", "mama mamos mamai mamą mama mamoje mama", "mamos mamų mamoms mamas mamomis mamose mamos")]
    [InlineData("katė", "katė katės katei katę kate katėje kate", "katės kačių katėms kates katėmis katėse katės")]
    [InlineData("naktis", "naktis nakties nakčiai naktį naktimi naktyje naktie", "naktys naktų naktims naktis naktimis naktyse naktys")]
    [InlineData("paslaptis", "paslaptis paslapties paslapčiai paslaptį paslaptimi paslaptyje paslaptie", "paslaptys paslapčių paslaptims paslaptis paslaptimis paslaptyse paslaptys")]
    [InlineData("šuo", "šuo šuns šuniui šunį šunimi šunyje šunie", "šunys šunų šunims šunis šunimis šunyse šunys")]
    [InlineData("žmogus", "žmogus žmogaus žmogui žmogų žmogumi žmoguje žmogau", "žmonės žmonių žmonėms žmones žmonėmis žmonėse žmonės")]
    public void Declines(string lemma, string singular, string plural)
    {
        Noun noun = Decline(lemma);

        Assert.Equal(singular, List(noun.Singular!));
        Assert.Equal(plural, List(noun.Plural));
    }

    [Theory]
    [InlineData("Jonas", "Jonai")]
    [InlineData("vėjas", "vėjau")]
    [InlineData("vyras", "vyre")]
    public void CallsFirstNamesDifferently(string lemma, string vocative) =>
        Assert.Equal(vocative, Decline(lemma).Singular?.Vocative);

    [Fact]
    public void SomeNounsHaveNoSingular()
    {
        Noun door = Decline("durys");

        Assert.Null(door.Singular);
        Assert.Equal(Gender.Feminine, door.Gender);
        Assert.Equal("durų", door.Plural.Genitive);
    }

    [Fact]
    public void TheLexiconCorrectsAMisleadingGender()
    {
        Assert.Equal(Gender.Feminine, Decline("dėdė").Gender);
        Assert.Equal(Gender.Masculine, TestData.Lexicon.FindNoun("dėdė").Value?.Gender);
    }

    [Fact]
    public void AcceptsLettersTypedWithSeparateAccents() =>
        Assert.Equal(Decline("katė"), Decline("katė".Normalize(NormalizationForm.FormD)));

    [Fact]
    public void RefusesAnUnknownEnding() =>
        Assert.Equal(new GrammarError.NoDeclension("taksi"), Noun.Decline("taksi").Error);

    private static Noun Decline(string lemma)
    {
        Assert.True(Noun.Decline(lemma).TryGet(out Noun? noun, out GrammarError? error), error?.Message);
        return noun;
    }

    private static string List(CaseForms forms) => string.Join(' ', Enum.GetValues<GrammaticalCase>().Select(value => forms[value]));
}
