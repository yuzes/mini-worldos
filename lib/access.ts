// Shared access code for the public demo: friends get the code, everyone
// else gets nothing. Checked twice: in proxy.ts (redirects pages, an
// "optimistic check") and again in every API route (the real check).
// With no ACCESS_CODE: open in development, closed in production. A deploy
// that forgot the code must not end up open to everyone.

export const ACCESS_COOKIE = "mw_access";
export const ACCESS_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

// The same cookie whether it comes from the unlock page or an invite link.
export function accessCookieOptions() {
  return {
    httpOnly: true, // page scripts cannot read it
    secure: process.env.NODE_ENV === "production", // HTTPS only on Vercel
    sameSite: "lax" as const,
    path: "/",
    maxAge: ACCESS_MAX_AGE_SECONDS,
  };
}

// A wrong code waits a little before the answer, which slows down guessing.
export const WRONG_CODE_DELAY_MS = 800;

function accessCode(): string | undefined {
  return process.env.ACCESS_CODE || undefined;
}

// What to do when no code is set.
function openWithoutCode(): boolean {
  return process.env.NODE_ENV !== "production";
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

// The cookie holds a hash of the code, not the code itself. Changing
// ACCESS_CODE in Vercel logs everyone out.
export function tokenFor(code: string): Promise<string> {
  return sha256Hex(`mini-worldos-access:${code}`);
}

// Compares in constant time, so response timing does not leak how many
// characters were right.
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function codeMatches(input: string): Promise<boolean> {
  const code = accessCode();
  if (!code) return openWithoutCode();
  return safeEqual(await tokenFor(input), await tokenFor(code));
}

export async function hasAccess(cookieValue: string | undefined): Promise<boolean> {
  const code = accessCode();
  if (!code) return openWithoutCode();
  if (!cookieValue) return false;
  return safeEqual(cookieValue, await tokenFor(code));
}

export async function currentToken(): Promise<string | null> {
  const code = accessCode();
  return code ? tokenFor(code) : null;
}

// For route handlers, which get a plain Request.
export function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return undefined;
}

export async function requestHasAccess(req: Request): Promise<boolean> {
  return hasAccess(readCookie(req, ACCESS_COOKIE));
}

export const ACCESS_DENIED = { error: "Access code required. / 需要访问密码。" };
