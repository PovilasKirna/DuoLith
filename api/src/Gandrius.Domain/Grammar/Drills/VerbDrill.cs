using Gandrius.Domain.Grammar.Rules;
using Gandrius.Domain.Grammar.Verbs;

namespace Gandrius.Domain.Grammar.Drills;

/// <summary>Put a verb in the right person, tense or mood.</summary>
internal static class VerbDrill
{
    public static GrammarResult<DrillPlan> Plan(SentenceFrame frame, Gap.VerbForm gap, GrammarRule rule, Lexicon lexicon)
    {
        if (!lexicon.FindVerb(gap.Verb).TryGet(out Verb? verb, out GrammarError? error))
        {
            return error;
        }

        if (HasOtherSubject(frame, gap.Person))
        {
            return new GrammarError.WrongSubject(Wording.Pronoun(gap.Person));
        }

        return (rule, gap.Tense) switch
        {
            (GrammarRule.Subject, _) => PlanPerson(frame, verb, gap),
            (GrammarRule.Command, Tense.Imperative) => PlanCommand(verb, gap.Person),
            (GrammarRule.Command, _) => new GrammarError.WrongTense(rule.Name, Tense.Imperative),
            (GrammarRule.UsedTo, Tense.PastFrequentative) => PlanUsedTo(verb, gap.Person),
            (GrammarRule.UsedTo, _) => new GrammarError.WrongTense(rule.Name, Tense.PastFrequentative),
            (GrammarRule.Would, Tense.Conditional) => PlanWould(verb, gap.Person),
            (GrammarRule.Would, _) => new GrammarError.WrongTense(rule.Name, Tense.Conditional),
            (GrammarRule.TimeWord timeWord, _) when timeWord.Tense == gap.Tense => PlanTense(frame, verb, gap.Person, timeWord),
            _ => new GrammarError.RuleDoesNotFit(rule.Name, gap.Tense.Code()),
        };
    }

    /// <summary>
    /// Whether the verb's own clause names someone else, as in "Aš eina". A sentence without a pronoun is fine, since
    /// Lithuanian often leaves it out. So is "Mama ir aš einame", where the pronoun is only a part of the subject.
    /// </summary>
    private static bool HasOtherSubject(SentenceFrame frame, Person person)
    {
        Person[] named =
        [
            .. frame.ClauseBeforeGap.Concat(frame.ClauseAfterGap).Select(PersonOf).OfType<Person>(),
        ];
        return named.Length > 0 && !named.Contains(person) && !frame.ClauseBeforeGap.Contains("ir");
    }

    /// <summary>Leaves out jos, which means both "they" and "her".</summary>
    private static Person? PersonOf(string pronoun) => pronoun switch
    {
        "aš" => Person.FirstSingular,
        "tu" => Person.SecondSingular,
        "jis" or "ji" or "jie" => Person.Third,
        "mes" => Person.FirstPlural,
        "jūs" => Person.SecondPlural,
        _ => null,
    };

    private static GrammarResult<DrillPlan> PlanPerson(SentenceFrame frame, Verb verb, Gap.VerbForm gap)
    {
        string pronoun = Wording.Pronoun(gap.Person);
        if (gap.Person is not Person.Third && frame.WordBeforeGap != pronoun)
        {
            return new GrammarError.WrongSubject(pronoun);
        }

        NamedForm answer = PersonForm(verb[gap.Tense], gap.Person);
        return new DrillPlan(
            answer,
            LikelyConfusions(gap.Person)
                .Union(Enum.GetValues<Person>())
                .Except([gap.Person])
                .Select(person => PersonForm(verb[gap.Tense], person)),
            gap.Person is Person.Third
                ? $"jis, ji and jie (he, she and they) all use {answer.Word}."
                : $"{pronoun} ({Wording.EnglishPronoun(gap.Person)}) goes with {answer.Word}.");
    }

    private static Person[] LikelyConfusions(Person person) => person switch
    {
        Person.FirstSingular => [Person.SecondSingular, Person.Third],
        Person.SecondSingular => [Person.FirstSingular, Person.Third],
        Person.Third => [Person.FirstSingular, Person.SecondSingular],
        Person.FirstPlural => [Person.Third, Person.SecondPlural],
        Person.SecondPlural => [Person.Third, Person.FirstPlural],
        _ => throw new ArgumentOutOfRangeException(nameof(person)),
    };

    private static GrammarResult<DrillPlan> PlanCommand(Verb verb, Person person)
    {
        (string Name, string Explanation)? wording = person switch
        {
            Person.SecondSingular => ("command to one friend", "Telling one friend what to do uses -k"),
            Person.SecondPlural => ("command to several people", "Telling several people what to do uses -kite"),
            _ => null,
        };
        if (wording is not var (name, explanation))
        {
            return new GrammarError.CommandToNobody();
        }

        string? answer = verb.Imperative[person];
        return new DrillPlan(
            new NamedForm(answer, name),
            [new NamedForm(verb.Infinitive, "dictionary form"), PersonForm(verb.Present, person)],
            $"{explanation}: {verb.Infinitive} becomes {answer}.");
    }

    private static DrillPlan PlanUsedTo(Verb verb, Person person)
    {
        NamedForm answer = TenseForm(verb, Tense.PastFrequentative, person);
        return new DrillPlan(
            answer,
            [TenseForm(verb, Tense.Present, person), TenseForm(verb, Tense.Future, person)],
            $"“Used to” has its own form, with -dav-: {verb.Infinitive} becomes {answer.Word}.");
    }

    private static DrillPlan PlanWould(Verb verb, Person person)
    {
        NamedForm answer = TenseForm(verb, Tense.Conditional, person);
        return new DrillPlan(
            answer,
            [TenseForm(verb, Tense.Present, person), TenseForm(verb, Tense.Future, person)],
            $"The “would” form of {verb.Infinitive}, with {Wording.Pronoun(person)}, is {answer.Word}.");
    }

    private static GrammarResult<DrillPlan> PlanTense(SentenceFrame frame, Verb verb, Person person, GrammarRule.TimeWord rule)
    {
        if (!frame.Has(rule.Name))
        {
            return new GrammarError.TimeWordMissing(rule.Name);
        }

        NamedForm answer = TenseForm(verb, rule.Tense, person);
        return new DrillPlan(
            answer,
            new[] { Tense.Present, Tense.Past, Tense.Future }
                .Except([rule.Tense])
                .Select(tense => TenseForm(verb, tense, person)),
            $"{rule.Reason}: {answer.Word}.");
    }

    private static NamedForm PersonForm(PersonForms forms, Person person) => new(forms[person], $"{Wording.Pronoun(person)} form");

    private static NamedForm TenseForm(Verb verb, Tense tense, Person person) => new(verb[tense][person], Wording.Name(tense));
}
