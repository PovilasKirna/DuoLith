namespace Gandrius.Application.Admin;

/// <summary>Tells the person and every admin, so that nobody gets into the panel without the others knowing.</summary>
public interface IRoleEmails
{
    /// <summary>When one can't be sent, only the log says so.</summary>
    Task SendAsync(RoleNews news, DateTimeOffset at);
}
