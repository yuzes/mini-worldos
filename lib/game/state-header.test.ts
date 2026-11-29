import { describe, expect, it } from "vitest";
import { frontier } from "@/lib/worlds/frontier";
import { decodeStateHeader, encodeStateHeader } from "./state-header";

describe("state header", () => {
  it("round-trips a state, including non-ASCII text", () => {
    const state = { ...frontier.initialState, location: "Rosa’s back room — “private”" };
    const header = encodeStateHeader(state);
    expect(header).toMatch(/^[\x20-\x7e]*$/); // ASCII only, safe for HTTP
    expect(decodeStateHeader(header)).toEqual(state);
  });

  it("returns null for a missing or broken header", () => {
    expect(decodeStateHeader(null)).toBeNull();
    expect(decodeStateHeader("%E0%A4%A")).toBeNull(); // bad encoding
    expect(decodeStateHeader(encodeURIComponent("{not json"))).toBeNull();
  });

  it("returns null for JSON that is not a valid state", () => {
    const bad = { ...frontier.initialState, moneyCents: -5 };
    expect(decodeStateHeader(encodeURIComponent(JSON.stringify(bad)))).toBeNull();
  });
});
