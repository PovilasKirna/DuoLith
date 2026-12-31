using System.Collections.Frozen;
using static Gandrius.Domain.Grammar.GrammaticalCase;

namespace Gandrius.Domain.Grammar.Rules;

/// <summary>Every rule a drill can teach: above all, which word asks for which case.</summary>
public static class RuleBook
{
    private static readonly GrammarRule.Government[] Prepositions =
    [
        AfterWord("į", Accusative, "į (to, into) takes the accusative"),
        AfterWord("pas", Accusative, "pas (to or at someone’s place) takes the accusative"),
        AfterWord("per", Accusative, "per (during, through, across) takes the accusative"),
        AfterWord("prieš", Accusative, "prieš (before, in front of) takes the accusative"),
        AfterWord("apie", Accusative, "apie (about) takes the accusative"),
        AfterWord("pro", Accusative, "pro (past, through) takes the accusative"),
        AfterWord("iš", Genitive, "iš (from) takes the genitive"),
        AfterWord("prie", Genitive, "prie (by, next to) takes the genitive"),
        AfterWord("ant", Genitive, "ant (on) takes the genitive"),
        AfterWord("po", Genitive, "po (after) takes the genitive"),
        AfterWord("už", Genitive, "už (behind) takes the genitive"),
        AfterWord("tarp", Genitive, "tarp (between) takes the genitive"),
        AfterWord("be", Genitive, "be (without) takes the genitive"),
        AfterWord("iki", Genitive, "iki (until, up to) takes the genitive"),
        AfterWord("nuo", Genitive, "nuo (from, since) takes the genitive"),
        AfterWord("virš", Genitive, "virš (above) takes the genitive"),
        AfterWord("su", Instrumental, "su (with) takes the instrumental"),
    ];

    private static readonly GrammarRule.Government[] Existence =
    [
        AfterWord("yra", Nominative, "What is there stays in the nominative"),
        AfterWord("nėra", Genitive, "nėra (there isn’t) takes the genitive", use: "ne"),
    ];

    /// <summary>Verbs with a direct object. The object turns from accusative to genitive when the verb is negated.</summary>
    private static readonly GrammarRule.Government[] VerbsWithObject =
    [
        AfterVerb("turėti", Accusative, "The thing you have is in the accusative", "object"),
        AfterVerb("mėgti", Accusative, "What you like, with mėgti, is in the accusative", "object"),
        AfterVerb("valgyti", Accusative, "What you eat is in the accusative", "object"),
        AfterVerb("gerti", Accusative, "What you drink is in the accusative", "object"),
        AfterVerb("žaisti", Accusative, "The game you play is in the accusative", "object"),
        AfterVerb("skaityti", Accusative, "What you read is in the accusative", "object"),
        AfterVerb("rašyti", Accusative, "What you write is in the accusative", "object"),
        AfterVerb("piešti", Accusative, "What you draw is in the accusative", "object"),
        AfterVerb("matyti", Accusative, "What you see is in the accusative", "object"),
        AfterVerb("auginti", Accusative, "What you raise or grow is in the accusative", "object"),
        AfterVerb("pirkti", Accusative, "What you buy is in the accusative", "object"),
        AfterVerb("lankyti", Accusative, "What you attend or visit is in the accusative", "object"),
    ];

    private static readonly GrammarRule.Government[] OtherVerbs =
    [
        AfterVerb("patikti", Nominative, "With patinka, the thing you like is the subject, so it stays in the nominative", "likes"),
        AfterVerb("skaudėti", Accusative, "The part that hurts is in the accusative", "aches"),
        AfterVerb("norėti", Genitive, "norėti (to want) takes the genitive", "wish"),
        AfterVerb("reikėti", Genitive, "reikia (to need) takes the genitive", "wish"),
        AfterVerb("laukti", Genitive, "laukti (to wait for) takes the genitive", "wish"),
        AfterVerb("linkėti", Genitive, "linkėti (to wish) takes the genitive", "wish"),
        AfterVerb("ieškoti", Genitive, "ieškoti (to look for) takes the genitive", "wish"),
        AfterVerb("padėti", Dative, "padėti (to help) takes the dative", "to"),
        AfterVerb("skambinti", Dative, "skambinti (to phone) takes the dative", "to"),
        AfterVerb("groti", Instrumental, "The instrument you play is in the instrumental", "tool"),
        AfterVerb("domėtis", Instrumental, "domėtis (to be interested in) takes the instrumental", "interest"),
    ];

    private static readonly GrammarRule.Government[] Meanings =
    [
        ByMeaning("object", Accusative, "The thing you do something to is in the accusative"),
        ByMeaning("when", Accusative, "The time when it happens goes in the accusative"),
        ByMeaning("long", Accusative, "How long something lasts goes in the accusative"),
        ByMeaning("whose", Genitive, "The owner is in the genitive"),
        ByMeaning("name", Genitive, "In a name like this, the first word is in the genitive", use: "whose"),
        ByMeaning("date", Genitive, "In a date, the month is in the genitive"),
        ByMeaning("to", Dative, "The person something is for is in the dative"),
        ByMeaning("who", Dative, "With patinka, the person who likes it is in the dative", use: "feels"),
        ByMeaning("needs", Dative, "With reikia, the person who needs it is in the dative", use: "feels"),
        ByMeaning("hurts", Dative, "With skauda, the person who is hurting is in the dative", use: "feels"),
        ByMeaning("tool", Instrumental, "The tool you use is in the instrumental"),
        ByMeaning("transport", Instrumental, "What you travel by is in the instrumental"),
        ByMeaning("path", Instrumental, "The way you go along is in the instrumental"),
        ByMeaning("job", Instrumental, "What someone is or becomes, after būti and tapti, is in the instrumental"),
        ByMeaning("where", Locative, "The place where something is goes in the locative"),
        ByMeaning("calling", Vocative, "Calling someone changes the ending"),
    ];

    private static readonly GrammarRule.Government[] Numbers =
    [
        new("many", Nominative, "After two to nine, use the plural", new Cue.SmallNumber(), "many"),
        new("lots", Genitive, "After ten to twenty, and after kiek or daug, use the genitive plural", new Cue.LargeNumber(), "lots"),
    ];

    private static readonly GrammarRule.TimeWord[] TimeWords =
    [
        new("pernai", Tense.Past, "pernai (last year) needs the past"),
        new("seniau", Tense.Past, "seniau (in the old days) needs the past"),
        new("vakar", Tense.Past, "vakar (yesterday) needs the past"),
        new("dabar", Tense.Present, "dabar (now) needs the present"),
        new("rytoj", Tense.Future, "rytoj (tomorrow) goes with the future"),
    ];

    private static readonly GrammarRule[] Forms =
    [
        new GrammarRule.Subject(),
        new GrammarRule.Command(),
        new GrammarRule.UsedTo(),
        new GrammarRule.Would(),
        new GrammarRule.Infinitive(),
        new GrammarRule.Agreement(),
        new GrammarRule.Comparison("than", Degree.Comparative, "Comparing one thing with another"),
        new GrammarRule.Comparison("most", Degree.Superlative, "The most of all"),
    ];

    /// <summary>Every rule that a drill can teach.</summary>
    public static IReadOnlyList<GrammarRule> All { get; } =
    [
        .. Prepositions,
        .. Existence,
        .. VerbsWithObject,
        .. VerbsWithObject.Select(rule => AfterNegatedVerb(rule.Name)),
        .. OtherVerbs,
        .. Meanings,
        .. Numbers,
        .. TimeWords,
        .. Forms,
    ];

    private static readonly FrozenDictionary<string, GrammarRule> ByName =
        All.ToFrozenDictionary(rule => rule.Name, StringComparer.Ordinal);

    public static GrammarRule? Find(string name) => ByName.GetValueOrDefault(Spelling.Compose(name));

    private static GrammarRule.Government AfterWord(string word, GrammaticalCase grammaticalCase, string reason, string? use = null) =>
        new(word, grammaticalCase, reason, new Cue.WordBefore(word), use ?? word);

    private static GrammarRule.Government AfterVerb(string infinitive, GrammaticalCase grammaticalCase, string reason, string use) =>
        new(infinitive, grammaticalCase, reason, new Cue.VerbForm(infinitive, Negated: false), use);

    private static GrammarRule.Government AfterNegatedVerb(string infinitive) => new(
        "ne" + infinitive,
        Genitive,
        "Say no, and the accusative turns into the genitive",
        new Cue.VerbForm(infinitive, Negated: true),
        "ne");

    private static GrammarRule.Government ByMeaning(string name, GrammaticalCase grammaticalCase, string reason, string? use = null) =>
        new(name, grammaticalCase, reason, new Cue.Meaning(), use ?? name);
}
