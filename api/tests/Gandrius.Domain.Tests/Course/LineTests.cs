using Gandrius.Domain.Course;

namespace Gandrius.Domain.Tests.Course;

public sealed class LineTests
{
    [Theory]
    [InlineData("w-kate")]
    [InlineData("4d-pirkome-bilietas-i-kauna")]
    public void AcceptsAnIdThatFitsInAnAddress(string id) =>
        Assert.Equal(id, new Line(id, "raides", 0, new Word("katė", "cat")).Id);

    [Theory]
    [InlineData("")]
    [InlineData("w kate")]
    [InlineData("w-katė")]
    [InlineData("w/kate")]
    [InlineData("w-kate\n")]
    public void RefusesAnyOtherId(string id) =>
        Assert.Throws<ArgumentException>(() => new Line(id, "raides", 0, new Word("katė", "cat")));
}
