using System.Buffers.Text;
using System.Security.Cryptography;
using Gandrius.Application.Progress;
using Gandrius.Domain.Progress;

namespace Gandrius.Infrastructure.Tests.Progress;

/// <summary>Shorter ways to do what a browser does.</summary>
public abstract class ProgressTest : DatabaseTest
{
    protected static GuestKey NewKey()
    {
        Assert.True(GuestKey.TryRead(Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32)), out var key));
        return key;
    }

    protected Task<Guid> FindLearnerAsync(GuestKey? key = null) =>
        RunAsync<FindLearner, Guid>(find => find.ExecuteAsync(key ?? NewKey(), default));

    protected Task<SavedProgress?> ReadAsync(Guid learner) =>
        RunAsync<ILearnerStore, SavedProgress?>(learners => learners.FindProgressAsync(learner, default));

    // Records compare dictionaries by reference, so each part is compared by itself.
    protected static void AssertSame(LearnerProgress expected, LearnerProgress actual)
    {
        Assert.Equal(expected.LessonsDone, actual.LessonsDone);
        Assert.Equal(expected.XpByDay, actual.XpByDay);
        Assert.Equal(expected.Hearts, actual.Hearts);
        Assert.Equal(expected.Items, actual.Items);
    }
}
