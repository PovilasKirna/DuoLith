using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Verbs;

namespace Gandrius.Domain.Tests.Grammar;

public class VerbTests
{
    /// <summary>UniMorph has no reflexive verbs, so they're checked here.</summary>
    [Theory]
    [InlineData(Tense.Present, "keliuosi keliesi keliasi keliamės keliatės")]
    [InlineData(Tense.Past, "kėliausi kėleisi kėlėsi kėlėmės kėlėtės")]
    [InlineData(Tense.Future, "kelsiuosi kelsiesi kelsis kelsimės kelsitės")]
    [InlineData(Tense.PastFrequentative, "keldavausi keldavaisi keldavosi keldavomės keldavotės")]
    [InlineData(Tense.Imperative, "- kelkis - kelkimės kelkitės")]
    [InlineData(Tense.Conditional, "kelčiausi keltumeisi keltųsi keltumėmės keltumėtės")]
    public void ConjugatesReflexiveVerbs(Tense tense, string forms) => Assert.Equal(forms, List(Find("keltis")[tense]));

    [Theory]
    [InlineData("būti", "bus")]
    [InlineData("lyti", "lis")]
    [InlineData("rašyti", "rašys")]
    [InlineData("grįžti", "grįš")]
    [InlineData("mesti", "mes")]
    public void FormsTheThirdPersonFuture(string infinitive, string future) => Assert.Equal(future, Find(infinitive).Future.Third);

    [Theory]
    [InlineData("eitis", "eina", "ėjo")]
    [InlineData("eit", "eina", "ėjo")]
    [InlineData("eiti", "einu", "ėjo")]
    [InlineData("eiti", "eina", "ėjau")]
    public void RefusesPrincipalPartsThatDoNotFitTogether(string infinitive, string present, string past) =>
        Assert.Equal(
            new GrammarError.NoConjugation(infinitive),
            Verb.Conjugate(new PrincipalParts(infinitive, present, past)).Error);

    private static Verb Find(string infinitive)
    {
        Assert.True(TestData.Lexicon.FindVerb(infinitive).TryGet(out Verb? verb, out GrammarError? error), error?.Message);
        return verb;
    }

    private static string List(PersonForms forms) => string.Join(' ', Enum.GetValues<Person>().Select(person => forms[person] ?? "-"));
}
