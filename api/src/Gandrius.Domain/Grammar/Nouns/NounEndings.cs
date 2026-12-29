namespace Gandrius.Domain.Grammar.Nouns;

/// <summary>
/// The noun endings, named after the nominative. Adjectives share many of them.
/// Columns: nominative, genitive, dative, accusative, instrumental, locative, vocative.
/// </summary>
internal static class NounEndings
{
    // Masculine: vyras; vėjas; Jonas; brolis; arklys; sūnus
    public static readonly CaseEndings As = CaseEndings.Of("as o ui ą u e e");
    public static readonly CaseEndings AsAfterJ = CaseEndings.Of("as o ui ą u uje au");
    public static readonly CaseEndings AsInFirstName = CaseEndings.Of("as o ui ą u e ai");
    public static readonly CaseEndings Ias = CaseEndings.Of("~as ~o ~ui ~ą ~u yje y");
    public static readonly CaseEndings Is = CaseEndings.Of("is ~o ~ui į ~u yje i");
    public static readonly CaseEndings Ys = CaseEndings.Of("ys ~o ~ui į ~u yje y");
    public static readonly CaseEndings Us = CaseEndings.Of("us aus ui ų umi uje au");

    public static readonly CaseEndings PluralAi = CaseEndings.Of("ai ų ams us ais uose ai");
    public static readonly CaseEndings PluralSoftAi = PluralAi.Softened();
    public static readonly CaseEndings PluralŪs = CaseEndings.Of("ūs ų ums us umis uose ūs");

    // Feminine: mama; marti; katė
    public static readonly CaseEndings A = CaseEndings.Of("a os ai ą a oje a");
    public static readonly CaseEndings I = CaseEndings.Of("i ~os ~ai ~ą ~a ~oje i");
    public static readonly CaseEndings Ė = CaseEndings.Of("ė ės ei ę e ėje e");

    public static readonly CaseEndings PluralOs = CaseEndings.Of("os ų oms as omis ose os");
    public static readonly CaseEndings PluralSoftOs = PluralOs.Softened();
    public static readonly CaseEndings PluralĖs = CaseEndings.Of("ės ~ų ėms es ėmis ėse ės");

    // Nouns in -is with the genitive -ies. Both genders have them, and only the dative singular differs: akis, dantis
    public static readonly CaseEndings IsIesFeminine = CaseEndings.Of("is ies ~ai į imi yje ie");
    public static readonly CaseEndings IsIesMasculine = CaseEndings.Of("is ies ~ui į imi yje ie");
    public static readonly CaseEndings PluralYs = CaseEndings.Of("ys ~ų ims is imis yse ys");
    public static readonly CaseEndings PluralYsHardGenitive = CaseEndings.Of("ys ų ims is imis yse ys");

    // Old nouns whose stem grows after the nominative: akm-uo, akm-ens
    public static readonly CaseEndings Akmuo = CaseEndings.Of("uo ens eniui enį eniu enyje enie");
    public static readonly CaseEndings Šuo = CaseEndings.Of("uo uns uniui unį unimi unyje unie");
    public static readonly CaseEndings Mėnuo = CaseEndings.Of("uo esio esiui esį esiu esyje esie");
    public static readonly CaseEndings Sesuo = CaseEndings.Of("uo ers eriai erį erimi eryje erie");
    public static readonly CaseEndings Duktė = CaseEndings.Of("ė ers eriai erį erimi eryje erie");
}
