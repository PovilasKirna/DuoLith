using System.Text.Json;
using Gandrius.Application.Accounts;
using Microsoft.AspNetCore.DataProtection;

namespace Gandrius.Api.Accounts;

/// <summary>Who the first step has shown someone to be, until they have done the second.</summary>
internal sealed class SecondStepCookie(IDataProtectionProvider protection)
    : BriefCookie(protection, "__Host-second-step", "Gandrius.SecondStep")
{
    private const string Purpose = "person";

    public void Keep(HttpContext context, ProvenIdentity person) =>
        Keep(context, Purpose, JsonSerializer.Serialize(person));

    /// <returns>Null when the first step is missing or too long ago.</returns>
    public ProvenIdentity? Read(HttpContext context) =>
        Read(context, Purpose) is { } text ? JsonSerializer.Deserialize<ProvenIdentity>(text) : null;
}
