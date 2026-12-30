using System.Collections.Concurrent;
using System.Net;
using System.Text.RegularExpressions;

namespace Gandrius.Infrastructure.Email;

/// <summary>
/// An email as `emails/` has made it, with places like {{code}} for what differs between people.
/// </summary>
internal sealed partial class EmailTemplate
{
    private static readonly ConcurrentDictionary<string, EmailTemplate> Loaded = new();

    private readonly string _subject;
    private readonly string _html;
    private readonly string _text;

    private EmailTemplate(string name) =>
        (_subject, _html, _text) = (Read(name, "subject.txt").Trim(), Read(name, "body.html"), Read(name, "body.txt"));

    /// <param name="name">The name of its folder.</param>
    public static EmailTemplate Load(string name) => Loaded.GetOrAdd(name, each => new EmailTemplate(each));

    public static bool Exists(string name) =>
        typeof(EmailTemplate).Assembly.GetManifestResourceInfo($"Email/{name}/subject.txt") is not null;

    /// <param name="values">What goes in each place. Something that's missing is an error, and never sent.</param>
    public EmailContent Fill(IReadOnlyDictionary<string, string> values) => new(
        Fill(_subject, values, value => value),
        Fill(_html, values, WebUtility.HtmlEncode),
        Fill(_text, values, value => value));

    /// <summary>In one go, so that nothing in a value is taken for a place.</summary>
    private static string Fill(
        string text, IReadOnlyDictionary<string, string> values, Func<string, string> escape) =>
        Place().Replace(text, place => escape(values[place.Groups[1].Value]));

    private static string Read(string name, string file)
    {
        using var stream = typeof(EmailTemplate).Assembly.GetManifestResourceStream($"Email/{name}/{file}")
            ?? throw new InvalidOperationException($"There's no {file} for the email {name}");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }

    [GeneratedRegex(@"\{\{(\w+)\}\}")]
    private static partial Regex Place();
}

internal sealed record EmailContent(string Subject, string Html, string Text);
