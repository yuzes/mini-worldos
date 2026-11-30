import { NextResponse } from "next/server";
import { z } from "zod";
import { ACCESS_COOKIE, accessCookieOptions, codeMatches, currentToken, WRONG_CODE_DELAY_MS } from "@/lib/access";

// POST /api/unlock  { code }  -> sets the access cookie if the code is right.
export async function POST(req: Request) {
  const parsed = z.object({ code: z.string().max(200) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  if (!(await codeMatches(parsed.data.code.trim()))) {
    await new Promise((resolve) => setTimeout(resolve, WRONG_CODE_DELAY_MS));
    return NextResponse.json({ error: "Wrong code. / 密码不对。" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  const token = await currentToken();
  if (token) res.cookies.set(ACCESS_COOKIE, token, accessCookieOptions());
  return res;
}
