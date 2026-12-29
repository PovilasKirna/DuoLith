using System.Diagnostics.CodeAnalysis;

namespace Gandrius.Domain.Grammar;

/// <summary>Either a value, or the reason the grammar rules refused to make one.</summary>
public sealed class GrammarResult<T>
    where T : class
{
    private GrammarResult(T? value, GrammarError? error)
    {
        Value = value;
        Error = error;
    }

    public T? Value { get; }

    public GrammarError? Error { get; }

    [MemberNotNullWhen(true, nameof(Value))]
    [MemberNotNullWhen(false, nameof(Error))]
    public bool IsAccepted => Error is null;

    public static implicit operator GrammarResult<T>(T value) => new(value, null);

    public static implicit operator GrammarResult<T>(GrammarError error) => new(null, error);

    public bool TryGet([NotNullWhen(true)] out T? value, [NotNullWhen(false)] out GrammarError? error)
    {
        value = Value;
        error = Error;
        return IsAccepted;
    }
}
