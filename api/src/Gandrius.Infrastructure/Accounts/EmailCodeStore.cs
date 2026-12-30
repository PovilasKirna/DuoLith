using System.Buffers.Binary;
using System.Globalization;
using System.Linq.Expressions;
using System.Security.Cryptography;
using System.Text;
using Gandrius.Application.Accounts;
using Gandrius.Application.Emails;
using Gandrius.Infrastructure.Database;
using Gandrius.Infrastructure.Email;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Accounts;

internal sealed class EmailCodeStore(GandriusDbContext database, IEmailCounter counter) : IEmailCodeStore
{
    private const int MaxTries = 5;
    private const int MaxPerAddress = 10;

    /// <summary>A school or an office can share an address of the internet.</summary>
    private const int MaxPerVisitor = 30;

    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(10);
    private static readonly TimeSpan Pause = TimeSpan.FromMinutes(1);
    private static readonly TimeSpan Day = TimeSpan.FromDays(1);

    public Task<CodeRequest> CreateAsync(
        EmailAddress address, string visitor, DateTimeOffset now, CancellationToken cancellationToken)
    {
        now = now.ToUniversalTime();
        var (addressHash, visitorHash) = (HashOf(address.Value), HashOf(visitor));
        return database.InLockedTransactionAsync(
            LockKeyOf(visitorHash),
            async cancellation =>
            {
                // Always after the visitor's, so that two requests never wait for each other.
                var addressKey = LockKeyOf(addressHash);
                await database.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock({addressKey})", cancellation);
                await ForgetOldAsync(now, cancellation);
                var forAddress = await TimesOf(code => code.AddressHash == addressHash).ToListAsync(cancellation);
                var forVisitor = await TimesOf(code => code.VisitorHash == visitorHash).ToListAsync(cancellation);
                TimeSpan[] waits =
                [
                    WaitFor(forAddress, 1, Pause, now),
                    WaitFor(forAddress, MaxPerAddress, Day, now),
                    WaitFor(forVisitor, MaxPerVisitor, Day, now),
                ];
                if (waits.Max() is var wait && wait > TimeSpan.Zero)
                {
                    return new CodeRequest(Code: null, wait);
                }

                await database.EmailCodes.Where(code => code.AddressHash == addressHash && code.EndedAt == null)
                    .ExecuteUpdateAsync(set => set.SetProperty(code => code.EndedAt, now), cancellation);
                var digits = RandomNumberGenerator.GetInt32(1_000_000).ToString("D6", CultureInfo.InvariantCulture);
                var browser = BrowserSecret.Create();
                database.Add(new EmailCode
                {
                    BrowserHash = browser.Hash,
                    AddressHash = addressHash,
                    VisitorHash = visitorHash,
                    CodeHash = browser.HashCode(digits),
                    CreatedAt = now,
                });
                await database.SaveChangesAsync(cancellation);
                return new CodeRequest(new NewCode(digits, browser), TimeSpan.Zero);
            },
            cancellationToken);
    }

    public Task<CodeCheck> CheckAsync(
        EmailAddress address, BrowserSecret browser, string code, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var hash = browser.Hash;
        return database.InTransactionAsync(
            async cancellation =>
            {
                // Tries at the same time wait for each other here, so that each of them counts.
                var sent = await database.EmailCodes
                    .FromSql($"SELECT * FROM accounts.email_codes WHERE browser_hash = {hash} FOR UPDATE")
                    .SingleOrDefaultAsync(cancellation);
                if (sent is null || sent.EndedAt is not null || now - sent.CreatedAt >= Lifetime)
                {
                    return new CodeCheck(IsRight: false, TriesLeft: 0);
                }

                if (CryptographicOperations.FixedTimeEquals(sent.CodeHash, browser.HashCode(code))
                    && sent.AddressHash.AsSpan().SequenceEqual(HashOf(address.Value)))
                {
                    return new CodeCheck(IsRight: true, MaxTries - sent.WrongTries);
                }

                sent.WrongTries++;
                if (sent.WrongTries == MaxTries)
                {
                    sent.EndedAt = now.ToUniversalTime();
                }

                await database.SaveChangesAsync(cancellation);
                return new CodeCheck(IsRight: false, MaxTries - sent.WrongTries);
            },
            cancellationToken);
    }

    public async Task<T?> UseAsync<T>(
        BrowserSecret browser,
        DateTimeOffset now,
        Func<CancellationToken, Task<T>> work,
        CancellationToken cancellationToken)
        where T : class
    {
        var (hash, at) = (browser.Hash, now.ToUniversalTime());
        var result = await database.InTransactionAsync(
            async cancellation =>
            {
                var isUsable = await database.EmailCodes.Where(code => code.BrowserHash == hash && code.EndedAt == null)
                    .ExecuteUpdateAsync(set => set.SetProperty(code => code.EndedAt, at), cancellation) > 0;
                return isUsable ? await work(cancellation) : null;
            },
            cancellationToken);
        if (result is not null)
        {
            await counter.CountAsync(AccountEmails.SignInCode, EmailEvent.CodeUsed);
        }

        return result;
    }

    public Task ForgetOldAsync(DateTimeOffset now, CancellationToken cancellationToken)
    {
        var yesterday = now.ToUniversalTime() - Day;
        return database.EmailCodes.Where(code => code.CreatedAt <= yesterday).ExecuteDeleteAsync(cancellationToken);
    }

    /// <summary>When the codes of the last day were made, the newest first.</summary>
    private IQueryable<DateTimeOffset> TimesOf(Expression<Func<EmailCode, bool>> whose) =>
        database.EmailCodes.Where(whose).Select(code => code.CreatedAt).OrderDescending();

    /// <summary>Until fewer than <paramref name="max"/> are younger than <paramref name="period"/>.</summary>
    private static TimeSpan WaitFor(List<DateTimeOffset> times, int max, TimeSpan period, DateTimeOffset now) =>
        times.Count < max ? TimeSpan.Zero : times[max - 1] + period - now;

    private static byte[] HashOf(string text) => SHA256.HashData(Encoding.UTF8.GetBytes(text));

    private static long LockKeyOf(byte[] hash) => BinaryPrimitives.ReadInt64BigEndian(hash);
}
