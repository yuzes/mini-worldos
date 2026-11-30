import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ACCESS_COOKIE, tokenFor } from "@/lib/access";
import { proxy } from "./proxy";

beforeEach(() => {
  process.env.ACCESS_CODE = "dry-creek-1876";
});
afterEach(() => {
  delete process.env.ACCESS_CODE;
});

describe("invite link", () => {
  it("sets the access cookie and drops the code from the address", async () => {
    const res = await proxy(new NextRequest("http://localhost/world/kamurocho?invite=dry-creek-1876&lang=zh"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost/world/kamurocho?lang=zh");
    expect(res.cookies.get(ACCESS_COOKIE)?.value).toBe(await tokenFor("dry-creek-1876"));
  });

  it("sends a wrong code to the unlock page, with no cookie", async () => {
    const res = await proxy(new NextRequest("http://localhost/?invite=guess"));
    expect(res.headers.get("location")).toContain("/unlock");
    expect(res.cookies.get(ACCESS_COOKIE)).toBeUndefined();
  });

  it("still sends visitors without an invite to the unlock page", async () => {
    const res = await proxy(new NextRequest("http://localhost/"));
    expect(res.headers.get("location")).toContain("/unlock");
  });
});
