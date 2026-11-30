import { describe, expect, it } from "vitest";
import { frontier } from "@/lib/worlds/frontier";
import { MODELS } from "@/lib/ai/models";
import { NO_CHANGE, type StateChange } from "./state";
import { resolveTurn, type ProposeResult, type Resolution } from "./resolve";

// A fake model: returns the queued answers in order, no network, no cost.
function fakeModel(answers: (Resolution | null)[]) {
  const calls: number[] = [];
  const propose = async (args: { history: unknown[] }): Promise<ProposeResult> => {
    calls.push(args.history.length);
    const resolution = answers.shift() ?? null;
    return { resolution, error: resolution ? undefined : "bad json", inputTokens: 100, outputTokens: 10, ms: 5 };
  };
  return { propose, calls };
}

const args = {
  world: frontier,
  state: frontier.initialState,
  history: [{ role: "user" as const, content: "I buy a whiskey." }],
  model: MODELS.cheap,
};
const res = (outcome: string, c: Partial<StateChange>): Resolution => ({ outcome, stateChange: { ...NO_CHANGE, ...c } });

describe("resolveTurn", () => {
  it("applies a valid change on the first try", async () => {
    const m = fakeModel([res("The player buys a whiskey.", { meterChanges: { money: { reason: "whiskey", delta: -15 } } })]);
    const r = await resolveTurn(args, m.propose);
    expect(r.status).toBe("applied");
    expect(r.attempts).toBe(1);
    expect(r.state.meters.money).toBe(3985);
  });

  it("retries once after a format error", async () => {
    const m = fakeModel([null, res("ok", { meterChanges: { money: { reason: "whiskey", delta: -15 } } })]);
    const r = await resolveTurn(args, m.propose);
    expect(r.status).toBe("applied");
    expect(r.attempts).toBe(2);
    expect(r.inputTokens).toBe(200); // both attempts are counted in the cost
  });

  it("feeds rule errors back to the model, which then fixes its answer", async () => {
    const m = fakeModel([
      res("The player uses the revolver.", { itemsLost: [{ item: "revolver", count: 1 }] }), // wrong name
      res("The player uses the revolver.", { itemsLost: [{ item: "Colt revolver", count: 1 }] }),
    ]);
    const r = await resolveTurn(args, m.propose);
    expect(r.status).toBe("applied");
    expect(m.calls).toEqual([1, 3]); // 2nd call saw: history + its answer + the rule errors
    expect(r.state.inventory["Colt revolver"]).toBeUndefined();
  });

  it("keeps the old state when the rules reject twice", async () => {
    const tooMuch = res("The player buys a horse.", { meterChanges: { money: { reason: "a horse", delta: -8000 } } });
    const r = await resolveTurn(args, fakeModel([tooMuch, tooMuch]).propose);
    expect(r.status).toBe("rejected");
    expect(r.state).toBe(args.state);
    expect(r.outcome).toMatch(/does not work out/);
  });

  it("keeps the old state when the format is wrong twice", async () => {
    const r = await resolveTurn(args, fakeModel([null, null]).propose);
    expect(r.status).toBe("invalid");
    expect(r.state).toBe(args.state);
  });
});
