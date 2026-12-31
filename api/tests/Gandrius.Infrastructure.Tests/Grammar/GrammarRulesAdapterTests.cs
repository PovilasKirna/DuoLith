using Gandrius.Domain.Course;
using Gandrius.Infrastructure.Grammar;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Grammar;

public sealed class GrammarRulesAdapterTests
{
    private readonly GrammarRulesAdapter _grammar = new(new LithuanianDictionary());

    [Fact]
    public void KeepsACommaInTheNameOfAForm()
    {
        var drill = Expand(new FramedDrill("Mes {gerti:prs.1pl} arbatą.", "We drink tea.", "person", []))!;

        Assert.Equal("Mes geri[ame] arbatą.", drill.Text);
        Assert.Equal("We drink tea.", drill.Translation);
        Assert.Contains(new DrillOption("a", "jis, ji and jie form"), drill.Options);
    }

    [Fact]
    public void LeavesOutTheCasesToAvoid()
    {
        var frame = new FramedDrill("Kava be {cukrus:gen}.", "Coffee without sugar.", "be", []);

        Assert.Contains("accusative", Expand(frame)!.Options.Select(option => option.Name));
        Assert.DoesNotContain("accusative", Expand(frame with { Avoid = ["acc"] })!.Options.Select(option => option.Name));
    }

    [Fact]
    public void KeepsTheSyllables()
    {
        var frame = new FramedDrill("Pyragas be {kava:gen}.", "A cake without coffee.", "be", [], "ka-VOS");

        Assert.Equal("ka-VOS", Expand(frame)!.Syllables);
    }

    [Theory]
    [InlineData("Kava be cukraus.", "be", "gen", "bad frame")]
    [InlineData("Kava be {cukrus:acc}.", "be", "gen", "be takes the gen, the frame says acc")]
    [InlineData("Kava be {cukrus:gen}.", "be", "gem", "unknown case “gem” to avoid")]
    public void SaysWhatIsWrong(string frame, string rule, string avoid, string expected)
    {
        var expansion = _grammar.Expand("d-1", new FramedDrill(frame, "", rule, [avoid]), SmallCourse.Create().Lexicon);

        Assert.Null(expansion.Drill);
        Assert.Equal([expected], expansion.Problems);
    }

    private WrittenDrill? Expand(FramedDrill drill) =>
        _grammar.Expand("d-1", drill, SmallCourse.Create().Lexicon).Drill;
}
