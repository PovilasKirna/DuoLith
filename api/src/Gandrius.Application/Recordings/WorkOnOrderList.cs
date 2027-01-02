using Gandrius.Application.Admin;
using Microsoft.Extensions.Logging;

namespace Gandrius.Application.Recordings;

/// <summary>
/// One run: makes the lines of a list for about a minute, and leaves the rest to the next run. Nobody may be watching, so it
/// has to notice itself when it spends credits for nothing.
/// </summary>
public sealed partial class WorkOnOrderList(
    IOrderListStore lists,
    IMemberStore members,
    MakeRecording make,
    TimeProvider clock,
    ILogger<WorkOnOrderList> logger)
{
    /// <summary>The last line can take a minute and a half more, and after five minutes Vercel stops the server.</summary>
    private static readonly TimeSpan BeginsLinesFor = TimeSpan.FromMinutes(1);

    /// <summary>Longer than one line may take, so a list that's free has no line in hand.</summary>
    private static readonly TimeSpan KeepsListFor = TimeSpan.FromMinutes(3);

    private const int ProblemsInARow = 3;

    /// <returns>Null when there's nothing to do, or another run does it.</returns>
    public Task<OrderListTurn?> TakeAsync(CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        return lists.TakeAsync(Guid.NewGuid(), now, now + KeepsListFor, cancellationToken);
    }

    /// <param name="stopping">The server has to stop. The line in hand is paid, so it's still finished.</param>
    /// <returns>Whether another run has to go on.</returns>
    public async Task<bool> ExecuteAsync(OrderListTurn turn, CancellationToken stopping)
    {
        var end = clock.GetUtcNow() + BeginsLinesFor;
        while (clock.GetUtcNow() < end && !stopping.IsCancellationRequested)
        {
            if (!await MakeNextAsync(turn))
            {
                return false;
            }
        }

        return await GoesOnAsync(turn, await lists.GiveBackAsync(turn, CancellationToken.None));
    }

    /// <returns>False when the list has ended, or another run has it.</returns>
    private async Task<bool> MakeNextAsync(OrderListTurn turn)
    {
        var rest = await lists.ReadRestAsync(turn.List, ProblemsInARow, CancellationToken.None);
        var now = clock.GetUtcNow();
        if (FindEnd(rest, now) is { } end)
        {
            return await EndAsync(turn, end);
        }

        if (rest.Next is not { } next)
        {
            return await EndAsync(turn, OrderListEnd.Done);
        }

        if (await members.FindAsync(turn.By, CancellationToken.None) is not { } member || !member.May(Right.MakeRecordings))
        {
            return await EndAsync(turn, OrderListEnd.NotAllowed);
        }

        if (!await GoesOnAsync(turn, await lists.OrderAsync(turn, next, now, now + KeepsListFor, CancellationToken.None)))
        {
            return false;
        }

        await make.MakeAsync(next);
        return true;
    }

    private async Task<bool> GoesOnAsync(OrderListTurn turn, TurnResult result)
    {
        switch (result)
        {
            case TurnResult.Done:
                return true;
            case TurnResult.HasToStop:
                return await EndAsync(turn, OrderListEnd.Stopped);
            default:
                LogLost(turn.List, turn.Run);
                return false;
        }
    }

    private OrderListEnd? FindEnd(OrderListRest rest, DateTimeOffset now)
    {
        var problems = rest.Last.Select(order => order.AsOf(now).Problem).ToList();
        if (problems is [RecordingProblem.NoCredits, ..])
        {
            return OrderListEnd.NoCredits;
        }

        if (problems.Count == ProblemsInARow && problems.TrueForAll(WillProbablyComeAgain))
        {
            return OrderListEnd.TooManyProblems;
        }

        return rest.Next is not null && !make.IsPossible ? OrderListEnd.NoKey : null;
    }

    /// <summary>A word that couldn't be cut out says nothing about the next one.</summary>
    private static bool WillProbablyComeAgain(RecordingProblem? problem) =>
        problem is RecordingProblem.Refused or RecordingProblem.NoAnswer or RecordingProblem.NotSaved;

    /// <returns>Always false, because there's nothing left to do.</returns>
    private async Task<bool> EndAsync(OrderListTurn turn, OrderListEnd why)
    {
        if (await lists.EndAsync(turn, why, clock.GetUtcNow(), CancellationToken.None) is { } end)
        {
            LogEnded(turn.List, end);
        }
        else
        {
            LogLost(turn.List, turn.Run);
        }

        return false;
    }

    [LoggerMessage(LogLevel.Information, "The list {List} has ended: {End}")]
    private partial void LogEnded(Guid list, OrderListEnd end);

    [LoggerMessage(LogLevel.Warning, "The list {List} isn't with the run {Run} any more")]
    private partial void LogLost(Guid list, Guid run);
}
