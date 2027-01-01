using Gandrius.Application.Accounts;
using Gandrius.Application.Progress;
using Gandrius.Infrastructure.Database;
using Gandrius.Tests.Support;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Tests.Accounts;

public sealed class RepairPasskeysTests : AccountTest
{
    [PostgresFact]
    public async Task APasskeyThatCouldNotBeReadIsThereAgain()
    {
        var ona = await SignInAsync(Ona, guest: null);
        await RunAsync<GandriusDbContext>(database => database.Database.MigrateAsync("CountEditionsOfLines"));
        await AddPasskeyAsync(ona, "LastPass", "null");
        await AddPasskeyAsync(ona, "Phone", """["internal"]""");
        await Assert.ThrowsAsync<InvalidOperationException>(() => FindPasskeysAsync(ona));

        await RunAsync<DatabaseMigrator>(migrator => migrator.MigrateAsync(default));

        Assert.Equal(["LastPass", "Phone"], (await FindPasskeysAsync(ona)).Select(passkey => passkey.Name).Order());
        Assert.Equal(1, await Database.QueryAsync<long>(
            """SELECT count(*) FROM accounts.passkeys WHERE data -> 'Transports' = '["internal"]'"""));
    }

    private Task<IReadOnlyList<Passkey>> FindPasskeysAsync(RememberedLearner learner) =>
        RunAsync<IPasskeyStore, IReadOnlyList<Passkey>>(passkeys => passkeys.FindAsync(learner.Id, default));

    private Task AddPasskeyAsync(RememberedLearner learner, string name, string transports) => Database.ExecuteAsync(
        $$"""
        INSERT INTO accounts.passkeys (credential_id, user_id, data)
        SELECT convert_to('{{name}}', 'UTF8'), id, '{
            "Name": "{{name}}", "Transports": {{transports}}, "CreatedAt": "2027-01-01T12:00:00+00:00", "SignCount": 0,
            "PublicKey": "AA==", "AttestationObject": "AA==", "ClientDataJson": "AA==",
            "IsBackedUp": true, "IsBackupEligible": true, "IsUserVerified": true
        }' FROM accounts.users WHERE learner_id = '{{learner.Id}}'
        """);
}
