using Gandrius.Domain.Grammar.Verbs;

namespace Gandrius.Domain.Grammar.Drills;

/// <summary>A verb in one time for each person, and forms of it that don't belong there.</summary>
/// <param name="Forms">In the order of <see cref="Person"/>.</param>
public sealed record VerbTable(IReadOnlyList<string> Forms, IReadOnlyList<string> Decoys, DrillForm Trains)
{
    public static GrammarResult<VerbTable> Fill(string infinitive, string tenseCode, Lexicon lexicon)
    {
        if (GrammarCodes.ParseTense(tenseCode) is not { } tense)
        {
            return new GrammarError.UnknownForm(tenseCode);
        }

        // Nobody commands themselves, so that table would have holes of its own.
        if (tense is Tense.Imperative)
        {
            return new GrammarError.TableOfCommands();
        }

        if (!lexicon.FindVerb(infinitive).TryGet(out Verb? verb, out GrammarError? error))
        {
            return error;
        }

        string[] forms = [.. verb[tense].All];
        string?[] others = [verb.Imperative.SecondSingular, tense is Tense.Past ? verb.Present.Third : verb.Past.Third];
        return new VerbTable(forms, [.. others.OfType<string>().Except(forms)], DrillForms.Of(tense));
    }
}
