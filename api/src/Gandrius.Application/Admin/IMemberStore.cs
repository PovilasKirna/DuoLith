namespace Gandrius.Application.Admin;

public interface IMemberStore
{
    /// <summary>Null without a role, also when it was taken away or the account is deleted.</summary>
    Task<Member?> FindAsync(Guid learnerId, CancellationToken cancellationToken);

    /// <summary>For the list of people, which says when everyone was last here.</summary>
    Task NoteVisitAsync(Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken);
}
