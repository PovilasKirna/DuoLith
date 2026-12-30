using System.Security.Cryptography;
using System.Text;
using Gandrius.Application.Accounts;
using Gandrius.Application.Progress;
using Gandrius.Infrastructure.Database;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Gandrius.Infrastructure.Accounts;

/// <summary>Identity makes the questions and checks the answers.</summary>
internal sealed partial class PasskeyStore(
    GandriusDbContext database,
    UserManager<Account> accounts,
    IPasskeyHandler<Account> handler,
    IAccountStore store,
    ILogger<PasskeyStore> logger) : IPasskeyStore
{
    public static void Configure(IdentityPasskeyOptions options)
    {
        // Face, finger or PIN, every time. So a passkey counts as two steps.
        options.UserVerificationRequirement = "required";

        // Nobody says who they are before they sign in, so the device has to know which account it's for.
        options.ResidentKeyRequirement = "required";
    }

    public async Task<IReadOnlyList<Passkey>> FindAsync(Guid learnerId, CancellationToken cancellationToken) =>
        await FindAccountAsync(learnerId, cancellationToken) is { } account
            ? [.. (await accounts.GetPasskeysAsync(account))
                .OrderByDescending(passkey => passkey.CreatedAt)
                .Select(passkey => new Passkey(passkey.CredentialId, passkey.Name ?? "Passkey", passkey.CreatedAt))]
            : [];

    public async Task<PasskeyQuestion?> AskForNewAsync(Guid learnerId, Uri site, CancellationToken cancellationToken)
    {
        if (await FindAccountAsync(learnerId, cancellationToken) is not { } account)
        {
            return null;
        }

        // The device shows this name when someone has several accounts here.
        var ways = await store.FindWaysToSignInAsync(learnerId, cancellationToken);
        var name = ways.Select(way => way.Address).FirstOrDefault(address => address is not null) ?? "Gandrius";
        var person = new PasskeyUserEntity { Id = account.Id.ToString(), Name = name, DisplayName = name };
        var question = await handler.MakeCreationOptionsAsync(person, RequestTo(site));
        return new PasskeyQuestion(question.CreationOptionsJson, question.AttestationState!);
    }

    public async Task<PasskeyQuestion> AskAsync(Uri site)
    {
        var question = await handler.MakeRequestOptionsAsync(user: null, RequestTo(site));
        return new PasskeyQuestion(question.RequestOptionsJson, question.AssertionState!);
    }

    public async Task<AddedPasskey> AddAsync(
        RememberedLearner learner,
        PasskeyAnswer answer,
        string name,
        Uri site,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var made = await handler.PerformAttestationAsync(new PasskeyAttestationContext
        {
            HttpContext = RequestTo(site),
            CredentialJson = answer.Credential,
            AttestationState = answer.State,
        });
        if (!made.Succeeded)
        {
            LogRefused(made.Failure.Message);
            return new AddedPasskey(AddPasskeyOutcome.Refused, []);
        }

        return await database.InTransactionAsync(
            async cancellation =>
            {
                if (await database.LockLearnerAsync(learner.Id, cancellation) is not { } row
                    || row.Stamp != learner.Stamp
                    || await FindAccountAsync(learner.Id, cancellation) is not { } account)
                {
                    return new AddedPasskey(AddPasskeyOutcome.SignedOut, []);
                }

                // Someone else can have been signed in here when the question was asked.
                if (made.UserEntity.Id != account.Id.ToString())
                {
                    return new AddedPasskey(AddPasskeyOutcome.Refused, []);
                }

                if (!await UseUpAsync(answer, now, cancellation))
                {
                    return new AddedPasskey(AddPasskeyOutcome.Refused, []);
                }

                if ((await accounts.GetPasskeysAsync(account)).Count >= IPasskeyStore.Limit)
                {
                    return new AddedPasskey(AddPasskeyOutcome.TooMany, []);
                }

                made.Passkey.Name = name;
                AccountStore.Check(await accounts.AddOrUpdatePasskeyAsync(account, made.Passkey));

                // Whoever removes it again doesn't have to be asked once more.
                await store.AnswerOfferAsync(learner.Id, now, cancellation);
                return new AddedPasskey(AddPasskeyOutcome.Added, AccountStore.AddressesOf(await store.FindWaysToSignInAsync(learner.Id, cancellation)));
            },
            cancellationToken);
    }

    public async Task<RememberedLearner?> SignInAsync(
        PasskeyAnswer answer, Uri site, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (await CheckAsync(answer, site) is not { } first)
        {
            return null;
        }

        var learnerId = first.User.LearnerId;
        return await database.InTransactionAsync(
            async cancellation =>
            {
                var learner = await database.LockLearnerAsync(learnerId, cancellation);

                // While this request waited, the passkey can have been removed, or used by someone who has a copy. It counts
                // how often it was used, which gives a copy away.
                if (learner is null
                    || await CheckAsync(answer, site) is not { } shown
                    || !await UseUpAsync(answer, now, cancellation))
                {
                    return null;
                }

                AccountStore.Check(await accounts.AddOrUpdatePasskeyAsync(shown.User, shown.Passkey));
                learner.NoteVisit(now);
                learner.DeletedAt = null;
                await database.SaveChangesAsync(cancellation);
                return new RememberedLearner(learner.Id, learner.Stamp);
            },
            cancellationToken);
    }

    public Task<RememberedLearner?> RemoveAsync(
        RememberedLearner learner, byte[] id, CancellationToken cancellationToken) =>
        database.InTransactionAsync<RememberedLearner?>(
            async cancellation =>
            {
                if (await database.LockLearnerAsync(learner.Id, cancellation) is not { } row
                    || row.Stamp != learner.Stamp
                    || await FindAccountAsync(learner.Id, cancellation) is not { } account)
                {
                    return null;
                }

                if (await accounts.GetPasskeyAsync(account, id) is null)
                {
                    return learner;
                }

                AccountStore.Check(await accounts.RemovePasskeyAsync(account, id));
                row.Stamp = Guid.NewGuid();
                await database.SaveChangesAsync(cancellation);
                return new RememberedLearner(row.Id, row.Stamp);
            },
            cancellationToken);

    /// <returns>Null when the answer is wrong.</returns>
    private async Task<ShownPasskey?> CheckAsync(PasskeyAnswer answer, Uri site)
    {
        var shown = await handler.PerformAssertionAsync(new PasskeyAssertionContext
        {
            HttpContext = RequestTo(site),
            CredentialJson = answer.Credential,
            AssertionState = answer.State,
        });
        if (shown.Succeeded)
        {
            return new ShownPasskey(shown.User, shown.Passkey);
        }

        LogRefused(shown.Failure.Message);
        return null;
    }

    /// <summary>
    /// Many passkeys don't count how often they were used, so nothing else would refuse the same answer a second time.
    /// </summary>
    /// <returns>False when the question had an answer before.</returns>
    private async Task<bool> UseUpAsync(PasskeyAnswer answer, DateTimeOffset now, CancellationToken cancellationToken)
    {
        now = now.ToUniversalTime();
        var ended = now - IPasskeyStore.Lifetime;
        await database.UsedPasskeyQuestions.Where(question => question.UsedAt < ended).ExecuteDeleteAsync(cancellationToken);
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(answer.State));
        return await database.Database.ExecuteSqlAsync(
            $"INSERT INTO accounts.used_passkey_questions (hash, used_at) VALUES ({hash}, {now}) ON CONFLICT DO NOTHING",
            cancellationToken) > 0;
    }

    /// <summary>
    /// Identity reads from a request which site it's for. It refuses an answer that another site got, or one inside a frame.
    /// </summary>
    private static DefaultHttpContext RequestTo(Uri site)
    {
        var context = new DefaultHttpContext();
        context.Request.Scheme = site.Scheme;
        context.Request.Host = HostString.FromUriComponent(site);
        context.Request.Headers.Origin = site.GetLeftPart(UriPartial.Authority);
        return context;
    }

    private Task<Account?> FindAccountAsync(Guid learnerId, CancellationToken cancellationToken) =>
        database.Users.SingleOrDefaultAsync(account => account.LearnerId == learnerId, cancellationToken);

    private sealed record ShownPasskey(Account User, UserPasskeyInfo Passkey);

    [LoggerMessage(LogLevel.Information, "A passkey was refused: {Reason}")]
    private partial void LogRefused(string reason);
}
