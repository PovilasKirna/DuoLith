using System.Globalization;
using System.Text.RegularExpressions;

namespace Gandrius.Domain.Course;

/// <summary>Someone says a price, a time or just a number, and learners pick what they mean.</summary>
/// <param name="Shows">In digits: "15 €", "3:30" or "15".</param>
public sealed partial record Number(string Text, string Translation, string Shows) : LineContent(Translation)
{
    private const int Most = 100;
    private const string Euros = " €";
    private static readonly string[] Hours =
        ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"];

    public override IEnumerable<string> Lithuanian => [Text];

    private int? Amount => AmountInDigits().Match(Shows) is { Success: true } match && Read(match, "amount") is > 0 and <= Most and var amount
        ? amount
        : null;

    private (int Hour, int Minutes)? Time =>
        TimeInDigits().Match(Shows) is { Success: true } match ? (Read(match, "hour"), Read(match, "minutes")) : null;

    public IEnumerable<string> FindProblems()
    {
        if (Amount is null && Time is null)
        {
            yield return $"shows \"{Shows}\", which isn't a price, a time or a number up to {Most}, such as 15 €, 3:30 or 15";
        }

        if (SaysHalf && Time is not { Minutes: 30 })
        {
            yield return "says half, so it needs a time such as 3:30";
        }
    }

    /// <summary>Only for a number without problems.</summary>
    public FinishedNumber Finish()
    {
        if (Time is var (hour, minutes))
        {
            var next = (hour % 12) + 1;
            return new FinishedNumber(
                Text,
                Translation,
                Shows,
                [.. TimesLike(hour, minutes)],
                "What time is it?",
                SaysHalf ? $"It says that half of the {Hours[next - 1]} hour has gone." : null);
        }

        var amount = Amount ?? throw new InvalidOperationException($"{Shows} is no number");
        var isPrice = Shows.EndsWith(Euros, StringComparison.Ordinal);
        return new FinishedNumber(
            Text,
            Translation,
            Shows,
            [.. AmountsLike(amount).Select(each => isPrice ? each + Euros : each.ToString(CultureInfo.InvariantCulture))],
            isPrice ? "How much is it?" : "Which number is it?",
            amount switch
            {
                > 10 and < 20 => "Numbers from 11 to 19 end in -lika.",
                >= 20 and < 100 when amount % 10 == 0 => "Twenty, thirty and so on end in -dešimt.",
                > 20 and < 100 => "The tens come first, and then the rest.",
                _ => null,
            });
    }

    /// <summary>"Pusė keturių" is half past three.</summary>
    private bool SaysHalf => Text.Contains("pusė", StringComparison.OrdinalIgnoreCase);

    /// <summary>Penki, penkiolika, penkiasdešimt and penkiasdešimt penki begin the same.</summary>
    private static int[] AmountsLike(int amount)
    {
        var (tens, ones) = (amount / 10, amount % 10);
        return amount switch
        {
            1 => [10, 11, 21],
            10 => [1, 11, 20],
            11 => [1, 10, 12],
            100 => [1, 10, 60],
            < 10 => [10 + ones, 10 * ones, 11 * ones],
            < 20 => [ones, 10 * ones, 11 * ones],
            _ when ones == 0 => [tens, 10 + tens, 11 * tens],
            _ when ones == tens => [ones, 10 + ones, 10 * ones],
            _ => [(10 * ones) + tens, 10 + ones, 10 * tens],
        };
    }

    /// <summary>With the hour before or after it, because Lithuanian counts towards the next one.</summary>
    private static string[] TimesLike(int hour, int minutes)
    {
        var (before, after) = (hour == 1 ? 12 : hour - 1, (hour % 12) + 1);
        return minutes switch
        {
            0 => [$"{hour}:30", $"{before}:30", $"{after}:00"],
            30 => [$"{after}:30", $"{after}:00", $"{hour}:00"],
            _ => [$"{hour}:{60 - minutes}", $"{after}:{minutes}", $"{after}:{60 - minutes}"],
        };
    }

    private static int Read(Match match, string part) => int.Parse(match.Groups[part].Value, CultureInfo.InvariantCulture);

    [GeneratedRegex("^(?<amount>[1-9][0-9]{0,2})( €)?$")]
    private static partial Regex AmountInDigits();

    [GeneratedRegex("^(?<hour>1[0-2]|[1-9]):(?<minutes>00|15|30|45)$")]
    private static partial Regex TimeInDigits();
}

/// <summary>A number with everything to choose from.</summary>
/// <param name="Decoys">Three others that are easy to mix up with it.</param>
/// <param name="Question">Such as "How much is it?"</param>
/// <param name="Tip">Null when there's nothing to say about it.</param>
public sealed record FinishedNumber(
    string Text,
    string Translation,
    string Shows,
    IReadOnlyList<string> Decoys,
    string Question,
    string? Tip) : LineContent(Translation)
{
    public override IEnumerable<string> Lithuanian => [Text];
}
