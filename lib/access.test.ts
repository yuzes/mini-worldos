import { afterEach, describe, expect, it, vi } from "vitest";
import { codeMatches, hasAccess, readCookie, tokenFor } from "./access";

afterEach(() => {
  delete process.env.ACCESS_CODE;
  vi.unstubAllEnvs();
});

describe("access gate", () => {
  it("is open when no ACCESS_CODE is set in development", async () => {
    expect(await hasAccess(undefined)).toBe(true);
  });

  it("is closed when no ACCESS_CODE is set in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(await hasAccess(undefined)).toBe(false);
    expect(await hasAccess("anything")).toBe(false);
    expect(await codeMatches("anything")).toBe(false);
  });

  it("needs the right cookie when ACCESS_CODE is set", async () => {
    process.env.ACCESS_CODE = "dry-creek-1876";
    expect(await hasAccess(undefined)).toBe(false);
    expect(await hasAccess("wrong")).toBe(false);
    expect(await hasAccess(await tokenFor("dry-creek-1876"))).toBe(true);
  });

  it("checks the code itself", async () => {
    process.env.ACCESS_CODE = "dry-creek-1876";
    expect(await codeMatches("dry-creek-1876")).toBe(true);
    expect(await codeMatches("dry-creek-1877")).toBe(false);
  });

  it("reads a cookie from a request header", () => {
    const req = new Request("http://x", { headers: { cookie: "a=1; mw_access=abc=; b=2" } });
    expect(readCookie(req, "mw_access")).toBe("abc=");
    expect(readCookie(req, "missing")).toBeUndefined();
  });
});
