import { describe, expect, it } from "vitest";
import { ledgerOf, turnsToMessages, turnsToModelHistory, turnsToRefereeHistory } from "./history";

const turns = [
  { turnNumber: 1, playerText: "I buy a whiskey.", narration: "Rosa pours you a glass." },
  { turnNumber: 2, playerText: "I ask about land.", narration: "She points at the hotel." },
];

describe("history", () => {
  it("rebuilds the chat in order, with stable ids", () => {
    const m = turnsToMessages(turns);
    expect(m.map((x) => x.id)).toEqual(["t1-player", "t1-gm", "t2-player", "t2-gm"]);
    expect(m[1]).toEqual({ id: "t1-gm", role: "gm", text: "Rosa pours you a glass." });
  });

  it("gives the model user/assistant pairs, then the new action", () => {
    const h = turnsToModelHistory(turns, "I go to the hotel.");
    expect(h.map((x) => x.role)).toEqual(["user", "assistant", "user", "assistant", "user"]);
    expect(h.at(-1)).toEqual({ role: "user", content: "I go to the hotel." });
  });

  it("works for the first turn of a new game", () => {
    expect(turnsToModelHistory([], "I look around.")).toEqual([{ role: "user", content: "I look around." }]);
  });

  it("gives the referee its own outcomes, falling back to the narration", () => {
    const h = turnsToRefereeHistory(
      [{ ...turns[0], outcome: "The player buys a whiskey for 15 cents." }, turns[1]],
      "I go to the hotel.",
    );
    expect(h[1]).toEqual({ role: "assistant", content: "The player buys a whiskey for 15 cents." });
    expect(h[3]).toEqual({ role: "assistant", content: "She points at the hotel." });
  });

  it("adds what each turn changed, so a paid drink is a record, not a guess", () => {
    const h = turnsToRefereeHistory([{ ...turns[0], outcome: "Rosa serves a whiskey.", ledger: "money -15 (whiskey)" }], "I ask her.");
    expect(h[1]).toEqual({ role: "assistant", content: "Rosa serves a whiskey. [Already counted: money -15 (whiskey)]" });
  });

  it("reads the ledger from stored changes, old and new shapes", () => {
    expect(ledgerOf({ meterChanges: { money: { reason: "whiskey", delta: -15 }, stamina: { reason: null, delta: 0 } } })).toBe(
      "money -15 (whiskey)",
    );
    expect(ledgerOf({ moneyCentsDelta: -75, payment: "room", staminaDelta: -2 })).toBe("money -75 (room); stamina -2");
    expect(ledgerOf(null)).toBeUndefined();
  });
});
