using System.ComponentModel;
using System.ComponentModel.DataAnnotations;
using Gandrius.Api.Accounts;
using Gandrius.Application.Accounts;
using Gandrius.Application.Admin;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Admin;

internal static class PeopleEndpoints
{
    /// <summary>Who may get into the panel. Only admins see addresses.</summary>
    public static void MapPeople(this IEndpointRouteBuilder admin)
    {
        var people = admin.MapGroup("/people").Needs(Right.ManagePeople);
        people.MapGet("", GetPeopleAsync)
            .WithName("GetPeople")
            .WithSummary("Everyone with a role, and what each role may do.");
        people.MapPost("/find", FindAsync)
            .WithName("FindPeople")
            .WithSummary("Accounts by their whole address.")
            .WithDescription("The address is in the body, so that it doesn't end up in a log.");
        people.MapPut("/{learner:guid}", GiveRoleAsync)
            .WithName("GiveRole")
            .WithSummary("Gives someone a role and a name, and tells them and every admin.")
            .WithDescription("It takes a sign-in from the last ten minutes. A 403 means that it's longer ago.")
            .ProducesProblem(StatusCodes.Status400BadRequest);
        people.MapDelete("/{learner:guid}", TakeRoleAsync)
            .WithName("TakeRole")
            .WithSummary("Takes someone's role away, and tells them and every admin.")
            .WithDescription("It takes a sign-in from the last ten minutes. A 403 means that it's longer ago.");
        people.MapPost("/{learner:guid}/sign-out", SignOutAsync)
            .WithName("SignOutPerson")
            .WithSummary("Signs someone out on every device.");
    }

    private static async Task<Ok<PeopleResponse>> GetPeopleAsync(IPeopleStore people, CancellationToken cancellationToken)
    {
        var found = await people.ListAsync(cancellationToken);
        return TypedResults.Ok(new PeopleResponse(
            [
                .. found.Select(person => new PersonResponse(
                    person.Member.LearnerId,
                    person.Member.Name.Value,
                    person.Member.Role,
                    TextOf(person.Addresses),
                    person.Since,
                    person.GivenBy,
                    person.LastHereAt)),
            ],
            [.. Enum.GetValues<Role>().Select(role => new RoleRights(role, Rights.Of(role)))]));
    }

    private static async Task<Ok<IEnumerable<FoundPersonResponse>>> FindAsync(
        FindRequest request, IPeopleStore people, CancellationToken cancellationToken)
    {
        var found = EmailAddress.TryRead(request.Address, out var address)
            ? await people.FindAsync(address, cancellationToken)
            : [];
        return TypedResults.Ok(found.Select(person => new FoundPersonResponse(
            person.LearnerId,
            TextOf(person.Addresses),
            person.LearningSince,
            person.LastSeenAt,
            person.HasPasskey,
            person.HasTwoSteps,
            person.Name,
            person.Role)));
    }

    private static async Task<Results<Ok<RoleChanged>, ProblemHttpResult>> GiveRoleAsync(
        Guid learner, RoleRequest request, HttpContext context, ChangeRole change, TimeProvider clock) =>
        !MemberName.TryRead(request.Name, out var name)
            ? Refuse(StatusCodes.Status400BadRequest, $"The name needs 1 to {MemberName.MaxLength} letters.")
            : !await context.HasJustSignedInAsync(clock.GetUtcNow())
                ? Refuse(StatusCodes.Status403Forbidden, "Sign in again first.")
                : Answer(await change.GiveAsync(context.ReadMember().LearnerId, learner, name, request.Role));

    private static async Task<Results<Ok<RoleChanged>, ProblemHttpResult>> TakeRoleAsync(
        Guid learner, HttpContext context, ChangeRole change, TimeProvider clock) =>
        !await context.HasJustSignedInAsync(clock.GetUtcNow())
            ? Refuse(StatusCodes.Status403Forbidden, "Sign in again first.")
            : Answer(await change.TakeAsync(context.ReadMember().LearnerId, learner));

    private static async Task<NoContent> SignOutAsync(
        Guid learner, HttpContext context, IPeopleStore people, TimeProvider clock, CancellationToken cancellationToken)
    {
        // Without an account, nobody is signed in with it either.
        await people.SignOutAsync(context.ReadMember().LearnerId, learner, clock.GetUtcNow(), cancellationToken);
        return TypedResults.NoContent();
    }

    /// <summary>Whoever isn't an admin any more gets what everyone without the right gets.</summary>
    private static Results<Ok<RoleChanged>, ProblemHttpResult> Answer(RoleOutcome outcome) =>
        outcome is RoleOutcome.NotAdmin
            ? Refuse(StatusCodes.Status404NotFound, "You aren't an admin any more.")
            : TypedResults.Ok(new RoleChanged(outcome));

    private static ProblemHttpResult Refuse(int status, string detail) =>
        TypedResults.Problem(detail, statusCode: status);

    private static IReadOnlyList<string> TextOf(IReadOnlyList<EmailAddress> addresses) =>
        [.. addresses.Select(address => address.Value)];
}

internal sealed record PeopleResponse(IReadOnlyList<PersonResponse> People, IReadOnlyList<RoleRights> Roles);

internal sealed record PersonResponse(
    Guid Learner,
    string Name,
    Role Role,
    IReadOnlyList<string> Addresses,
    DateTimeOffset Since,
    [property: Description("Who gave it. Null for the first one, or when they have left.")] string? GivenBy,
    [property: Description("Null when they haven't opened the panel yet.")] DateTimeOffset? LastHereAt);

internal sealed record RoleRights(Role Role, IReadOnlyList<Right> Rights);

internal sealed record FindRequest([property: MaxLength(320)] string Address);

internal sealed record FoundPersonResponse(
    Guid Learner,
    IReadOnlyList<string> Addresses,
    DateTimeOffset LearningSince,
    DateTimeOffset LastSeenAt,
    bool HasPasskey,
    bool HasTwoSteps,
    [property: Description("What the others call them, or did.")] string? Name,
    Role? Role);

internal sealed record RoleRequest([property: Description("What the others see.")] string Name, Role Role);

internal sealed record RoleChanged(RoleOutcome Result);
