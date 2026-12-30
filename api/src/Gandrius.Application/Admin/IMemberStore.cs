namespace Gandrius.Application.Admin;

public interface IMemberStore
{
    /// <summary>Null without a role, also when it was taken away or the account is deleted.</summary>
    Task<Member?> FindAsync(Guid learnerId, CancellationToken cancellationToken);

    /// <summary>For the list of people, which says when everyone was last here.</summary>
    Task NoteVisitAsync(Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>Without anyone in the panel to do it. The history says that a command did.</summary>
    Task<MakeAdminOutcome> MakeAdminAsync(
        Guid learnerId, MemberName name, DateTimeOffset now, CancellationToken cancellationToken);
}

public enum MakeAdminOutcome
{
    Made,

    /// <summary>Nothing has changed, not even the name.</summary>
    IsAlready,

    /// <summary>Nobody has this id, or it's a guest, or the account is deleted.</summary>
    NoAccount,

    /// <summary>They have neither a passkey nor two steps, so they couldn't get in.</summary>
    NoKey,
}
