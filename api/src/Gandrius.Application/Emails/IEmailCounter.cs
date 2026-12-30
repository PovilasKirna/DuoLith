namespace Gandrius.Application.Emails;

/// <summary>How each email does: a number for each email, day and thing that happened. It never says who.</summary>
public interface IEmailCounter
{
    /// <summary>Whether we send an email with this name.</summary>
    bool Knows(string email);

    /// <summary>Never throws. A number that's missing is better than an email that isn't sent.</summary>
    /// <param name="email">The name of its template, such as "StreakEnds".</param>
    Task CountAsync(string email, EmailEvent what);
}

/// <summary>Saved by these names.</summary>
public enum EmailEvent
{
    Sent,

    /// <summary>Or nobody knows whether it was.</summary>
    NotSent,

    /// <summary>Someone came with the button in the email.</summary>
    Button,

    /// <summary>Someone came with the small link below the card.</summary>
    Footer,

    /// <summary>Someone typed the code from the email.</summary>
    CodeUsed,
}
