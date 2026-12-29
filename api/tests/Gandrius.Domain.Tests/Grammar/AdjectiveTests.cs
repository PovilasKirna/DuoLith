using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Adjectives;

namespace Gandrius.Domain.Tests.Grammar;

public class AdjectiveTests
{
    [Theory]
    [InlineData("geras", "geresnis", "geriausias")]
    [InlineData("žalias", "žalesnis", "žaliausias")]
    [InlineData("gražus", "gražesnis", "gražiausias")]
    [InlineData("saldus", "saldesnis", "saldžiausias")]
    [InlineData("didelis", "didesnis", "didžiausias")]
    public void Compares(string lemma, string comparative, string superlative)
    {
        Adjective adjective = Decline(lemma);

        Assert.Equal(adjective, adjective.To(Degree.Positive));
        Assert.Equal(comparative, adjective.To(Degree.Comparative).Lemma);
        Assert.Equal(superlative, adjective.To(Degree.Superlative).Lemma);
    }

    [Theory]
    [InlineData(Degree.Comparative, "geresnis geresni geresnė geresnės")]
    [InlineData(Degree.Superlative, "geriausias geriausi geriausia geriausios")]
    public void ComparedAdjectivesDecline(Degree degree, string nominatives)
    {
        Adjective adjective = Decline("geras").To(degree);

        Assert.Equal(
            nominatives.Split(' '),
            from gender in Enum.GetValues<Gender>()
            from number in Enum.GetValues<GrammaticalNumber>()
            select adjective.In(gender, number).Nominative);
    }

    [Fact]
    public void AComparedAdjectiveIsTheSameAsOneDeclinedFromItsDictionaryForm()
    {
        Adjective good = Decline("geras");

        Assert.Equal(Decline("geresnis"), good.To(Degree.Comparative));
        Assert.Equal(Decline("geriausias"), good.To(Degree.Superlative));
    }

    private static Adjective Decline(string lemma)
    {
        Assert.True(Adjective.Decline(lemma).TryGet(out Adjective? adjective, out GrammarError? error), error?.Message);
        return adjective;
    }
}
