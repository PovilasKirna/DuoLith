using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Course;

/// <summary>
/// What learners have or have had, also when an earlier version is live again. They can have finished those lessons, and
/// the version can come back at any time.
/// </summary>
internal static class EveryRelease
{
    /// <summary>Its lessons are stored by number in what learners did, so they have to stay where they are.</summary>
    public static Task<bool> HasReleasedTopicAsync(
        this GandriusDbContext database, string id, CancellationToken cancellationToken) =>
        database.Database.SqlQuery<bool>($"""
            SELECT EXISTS (
                SELECT 1 FROM course.releases,
                    json_array_elements(content -> 'levels') AS level,
                    json_array_elements(level -> 'topics') AS topic
                WHERE topic ->> 'id' = {id}) AS "Value"
            """).SingleAsync(cancellationToken);

    public static Task<bool> HasReleasedLineAsync(
        this GandriusDbContext database, string id, CancellationToken cancellationToken) =>
        database.Database.SqlQuery<bool>($"""
            SELECT EXISTS (
                SELECT 1 FROM course.releases, json_array_elements(content -> 'lines') AS line
                WHERE line ->> 'id' = {id}) AS "Value"
            """).SingleAsync(cancellationToken);
}
