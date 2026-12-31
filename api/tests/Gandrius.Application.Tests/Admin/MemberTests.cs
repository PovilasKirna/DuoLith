using Gandrius.Application.Admin;

namespace Gandrius.Application.Tests.Admin;

public sealed class MemberTests
{
    [Fact]
    public void AnEditorChecksAndEditsButDoesNotSpendReleaseOrSeePeople() =>
        Assert.Equal(
            [Right.CheckLines, Right.EditCourse, Right.DecideAnswers, Right.SeeInsights], Rights.Of(Role.Editor));

    [Fact]
    public void AnAdminMayDoEverything() => Assert.Equal(Enum.GetValues<Right>(), Rights.Of(Role.Admin));

    [Theory]
    [InlineData("Ona", "Ona")]
    [InlineData("  Ona Onaitė ", "Ona Onaitė")]
    public void ANameLosesTheSpacesAroundIt(string typed, string expected)
    {
        Assert.True(MemberName.TryRead(typed, out var name));
        Assert.Equal(expected, name.Value);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("  ")]
    [InlineData("Ona\nJonas")]
    [InlineData("A name that is much too long for a list of people")]
    public void RefusesWhatIsNoName(string? typed) => Assert.False(MemberName.TryRead(typed, out _));
}
