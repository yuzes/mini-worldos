import { NextResponse } from "next/server";
import { z } from "zod";
import { ACCESS_COOKIE, ACCESS_MAX_AGE_SECONDS, codeMatches, currentToken } from "@/lib/access";

// POST /api/unlock  { code }  -> sets the access cookie if the code is right.
export async function POST(req: Request) {
  const parsed = z.object({ code: z.string().max(200) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  if (!(await codeMatches(parsed.data.code.trim()))) {
    await new Promise((resolve) => setTimeout(resolve, 800)); // slows down guessing
    return NextResponse.json({ error: "Wrong code. / 密码不对。" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  const token = await currentToken();
  if (token) {
    res.cookies.set(ACCESS_COOKIE, token, {
      httpOnly: true, // page scripts cannot read it
      secure: process.env.NODE_ENV === "production", // HTTPS only on Vercel
      sameSite: "lax",
      path: "/",
      maxAge: ACCESS_MAX_AGE_SECONDS,
    });
  }
  return res;
}
