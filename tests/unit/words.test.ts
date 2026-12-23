import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/demo/catalogue";
import { advise } from "@/lib/domain/companion";

const found = (text: string) => advise(initialState(), text).directions.map(({ id }) => id ?? "");

describe("matching plain words without AI", () => {
  it.each([
    ["games", "plan-family-games-1"], ["Game night", "plan-family-games-1"], ["puzzles", "outing-puzzle-table"], ["something peaceful", "plan-lake-walk-1"],
    ["chai", "plan-easy-badminton-1"], ["block printing", "plan-block-printing-1"], ["a slow breakfast", "plan-sunday-dosa-1"],
  ])("finds something for “%s”", (text, id) => expect(found(text)[0]).toBe(id));
  it("doesn’t take a game of badminton for a board game", () => {
    expect(advise(initialState(), "a game of badminton").reply).toBe("Here’s what matches badminton. You decide.");
    expect(advise(initialState(), "badminton and board games").reply).toContain("badminton and board games");
  });
  it("shows a weekly plan once", () => expect(found("games").filter((id) => id.startsWith("plan-family-games"))).toHaveLength(1));
  it("says so when there is nothing, and offers a way on", () => {
    expect(advise(initialState(), "opera")).toMatchObject({ reply: "I couldn’t find that on familr yet. You could ask people, or start it yourself.", directions: [{ id: "community-new" }, { id: "create" }] });
  });
});
