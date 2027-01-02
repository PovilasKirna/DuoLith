using Gandrius.Domain.Course;

namespace Gandrius.Tests.Support;

internal static class Talks
{
    /// <summary>Somebody orders tea. One question is about the talk, and one asks for the last line.</summary>
    public static Talk AtTheCafe => new(
        "At the café",
        [new TalkPerson("The waiter", "zilvinas"), new TalkPerson("Ona", "rima")],
        [
            new TalkTurn("The waiter", "Ko norėtumėte?", "What would you like?"),
            new TalkTurn("Ona", "Norėčiau arbatos.", "I’d like some tea."),
            new TalkTurn("The waiter", "Su pienu ar be pieno?", "With milk or without milk?"),
            new TalkTurn("Ona", "Be pieno, prašau.", "Without milk, please."),
        ],
        [
            new MeaningQuestion("What does Ona want?", "Tea without milk", ["Tea with milk", "Coffee without milk"]),
            new ReplyQuestion(3, ["Štai jūsų sąskaita.", "Ko norėtumėte?"]),
        ]);
}
