import { describe, expect, it } from "vitest";
import { planSummary } from "./memory";

describe("planSummary", () => {
  it("does nothing until 18 turns are unsummarized", () => {
    expect(planSummary(1, 0)).toBeNull();
    expect(planSummary(17, 0)).toBeNull();
  });

  it("folds the oldest 10 turns once 18 are unsummarized", () => {
    expect(planSummary(18, 0)).toEqual({ from: 1, to: 10 });
  });

  it("then waits for the next 10", () => {
    expect(planSummary(19, 10)).toBeNull();
    expect(planSummary(27, 10)).toBeNull();
    expect(planSummary(28, 10)).toEqual({ from: 11, to: 20 });
  });

  it("catches up if a summary was missed", () => {
    expect(planSummary(30, 0)).toEqual({ from: 1, to: 10 });
  });
});
