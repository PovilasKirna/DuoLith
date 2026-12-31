using Gandrius.Application.Reports;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Reports;

internal sealed class ReportStore(GandriusDbContext database) : IReportStore
{
    public Task SaveAsync(Report report, DateTimeOffset at, CancellationToken cancellationToken) =>
        database.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO progress.reports (id, item_id, exercise, problem, course_version, answer_id, reported_at)
            VALUES ({report.Id}, {report.LineId}, {report.Exercise}, {report.Problem.ToString()}, {report.CourseVersion},
                {report.AnswerId}, {at.ToUniversalTime()})
            ON CONFLICT (id) DO NOTHING
            """,
            cancellationToken);
}
