using Gandrius.Application.Answers;
using Gandrius.Domain.Course;

namespace Gandrius.Application.Tests.Answers;

public sealed class PhraseAnswersTests
{
    [Theory]
    [InlineData("Aš mėgstu ledus.", "man patinka ledai", "Man patinka ledai.")]
    [InlineData("Aš mėgstu ledus.", " Man patinka ledai! ", "Man patinka ledai!")]
    [InlineData("Ar mėgsti pieną?", "ar tau patinka pienas", "Ar tau patinka pienas?")]
    [InlineData("iki pasimatymo", "Sudie", "Sudie")]
    public void AnAnswerGetsTheCapitalAndTheFullStopOfTheText(string text, string given, string added) =>
        Assert.Equal(["Ačiū", added], new Phrase(text, "", ["Ačiū"], []).WithAnswer(given).Alternatives);

    [Theory]
    [InlineData("labai, skanu", true)]
    [InlineData("SKANU!", true)]
    [InlineData("labai skanų", false)]
    [InlineData("labai ska[nu]", false)]
    public void CapitalsAndCommasDontMatter(string given, bool isRight) =>
        Assert.Equal(isRight, new Phrase("Labai skanu.", "", ["Skanu"], []).HasAnswer(given));
}
