using Gandrius.Infrastructure.Grammar;

namespace Gandrius.Infrastructure.Tests.Grammar;

public sealed class LithuanianDictionaryTests
{
    private readonly LithuanianDictionary _dictionary = new();

    [Theory]
    [InlineData("katė")]
    [InlineData("kates")]
    [InlineData("Šuo")]
    [InlineData("nevalgau")]
    [InlineData("vilnius")]
    [InlineData("Vilniuje")]
    [InlineData("apibėgti")]
    [InlineData("aplankyti")]
    [InlineData("VILNIUS")]
    [InlineData("viLNiuje")]
    [InlineData("keltis")]
    [InlineData("apkelti")]
    public void KnowsAWordInAnyForm(string word) => Assert.True(_dictionary.Has(word));

    [Theory]
    [InlineData("kaate")]
    [InlineData("katėx")]
    [InlineData("coffee")]
    [InlineData("a1")]
    [InlineData("apbėgti")]
    [InlineData("apsikeltis")]
    [InlineData("besispintas")]
    public void DoesNotKnowAMisspelling(string word) => Assert.False(_dictionary.Has(word));

    [Theory]
    [InlineData("mama", "mamos")]
    [InlineData("tėtis", "tėčio")]
    [InlineData("brolis", "Broliui")]
    [InlineData("sesuo", "seserį")]
    [InlineData("geras", "gera")]
    [InlineData("geras", "geri")]
    [InlineData("geriu", "geria")]
    [InlineData("turiu", "turi")]
    [InlineData("neturiu", "neturi")]
    [InlineData("vilnius", "Vilniuje")]
    public void FormsOfOneWordShareAnEntry(string one, string other) =>
        Assert.NotEmpty(_dictionary.EntriesOf(one).Intersect(_dictionary.EntriesOf(other)));

    [Theory]
    [InlineData("mama", "tėtis")]
    [InlineData("geras", "gerti")]
    [InlineData("turiu", "neturiu")]
    [InlineData("eiti", "ateiti")]
    public void OtherWordsDoNot(string one, string other) =>
        Assert.Empty(_dictionary.EntriesOf(one).Intersect(_dictionary.EntriesOf(other)));

    [Theory]
    [InlineData("megstu", "mėgstu")]
    [InlineData("Nemegstu", "Nemėgstu")]
    [InlineData("zasis", "žąsis")]
    public void FindsAWordWithTheRightMarks(string written, string meant) =>
        Assert.Contains(meant, _dictionary.SimilarTo(written));

    [Fact]
    public void HasNothingSimilarForAWordThatIsntOne() => Assert.Empty(_dictionary.SimilarTo("xqzwk"));
}
