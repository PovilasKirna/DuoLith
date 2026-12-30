namespace Gandrius.Application.Reminders;

public interface IReminderStore
{
    /// <summary>Everyone with an account that isn't deleted. Guests have no address.</summary>
    Task<int> CountPeopleAsync(CancellationToken cancellationToken);
}
