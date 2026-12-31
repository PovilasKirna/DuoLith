using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Drills;
using Gandrius.Domain.Grammar.Verbs;

namespace Gandrius.Domain.Tests.Grammar;

public sealed class VerbTableTests
{
    private readonly Lexicon _lexicon = new(
        [new PrincipalParts("gerti", "geria", "gėrė"), new PrincipalParts("turėti", "turi", "turėjo")], []);

    [Theory]
    [InlineData("gerti", "prs", DrillForm.Present, "geriu geri geria geriame geriate", "gerk gėrė")]
    [InlineData("gerti", "pst", DrillForm.Past, "gėriau gėrei gėrė gėrėme gėrėte", "gerk geria")]
    [InlineData("gerti", "fut", DrillForm.Future, "gersiu gersi gers gersime gersite", "gerk gėrė")]
    [InlineData("turėti", "prs", DrillForm.Present, "turiu turi turi turime turite", "turėk turėjo")]
    public void HasAFormForEachPersonAndTwoThatDontBelong(string verb, string time, DrillForm trains, string forms, string decoys)
    {
        var table = VerbTable.Fill(verb, time, _lexicon).Value!;

        Assert.Equal(forms.Split(' '), table.Forms);
        Assert.Equal(decoys.Split(' '), table.Decoys);
        Assert.Equal(trains, table.Trains);
    }

    [Theory]
    [InlineData("gerti", "gen", "unknown form “gen”")]
    [InlineData("gerti", "imp", "a table needs a form for each person, and nobody commands themselves")]
    [InlineData("valgyti", "prs", "verb not in lexicon: valgyti")]
    public void SaysWhyThereIsNoTable(string verb, string time, string expected)
    {
        Assert.False(VerbTable.Fill(verb, time, _lexicon).TryGet(out _, out var error));
        Assert.Equal(expected, error!.Message);
    }
}
