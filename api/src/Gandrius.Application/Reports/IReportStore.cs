namespace Gandrius.Application.Reports;

public interface IReportStore
{
    /// <summary>Saves it once. An id that was sent before is skipped.</summary>
    Task SaveAsync(Report report, DateTimeOffset at, CancellationToken cancellationToken);
}
