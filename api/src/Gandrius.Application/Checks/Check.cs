namespace Gandrius.Application.Checks;

/// <summary>
/// What someone said about one text or one sound: right, or wrong. It belongs to what they saw or heard, so a line with
/// another text or another recording has to be checked again.
/// </summary>
/// <param name="Id">From the browser, so that sending it twice counts once.</param>
/// <param name="LineId">The line on the screen. Lines with the same text share the check of their recording.</param>
/// <param name="Hash">Of the text as <see cref="CheckedText"/> writes it, or of the recording.</param>
public sealed record Check(Guid Id, string LineId, CheckSubject Subject, string Hash, bool IsRight, CheckNote? Note);

public enum CheckSubject
{
    Text,
    Sound,
}

/// <summary>What's wrong, in the words of whoever noticed.</summary>
public sealed record CheckNote
{
    public const int MaxLength = 200;

    private CheckNote(string value) => Value = value;

    public string Value { get; }

    /// <summary>Null when there's nothing in it.</summary>
    /// <returns>False when it's too long.</returns>
    public static bool TryRead(string? text, out CheckNote? note)
    {
        var value = text?.Trim() ?? "";
        note = value.Length is 0 or > MaxLength ? null : new CheckNote(value);
        return value.Length <= MaxLength;
    }

    public override string ToString() => Value;
}
