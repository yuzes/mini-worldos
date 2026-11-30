import { NextResponse, type NextRequest } from "next/server";
import {
  ACCESS_COOKIE,
  ACCESS_DENIED,
  accessCookieOptions,
  codeMatches,
  currentToken,
  hasAccess,
  WRONG_CODE_DELAY_MS,
} from "@/lib/access";

// Runs before every page and API route except the ones in `matcher` below.
// Without a valid access cookie: pages redirect to /unlock, APIs get a 401.
// The API routes check again themselves; this is the first line only.
export async function proxy(request: NextRequest) {
  // Invite link: any page with ?invite=<access code> sets the cookie, then
  // reloads the page without the code, so it does not stay in the address bar.
  const invite = request.nextUrl.searchParams.get("invite");
  if (invite !== null && !request.nextUrl.pathname.startsWith("/api/")) {
    const token = (await codeMatches(invite.trim())) ? await currentToken() : null;
    if (token) {
      const url = request.nextUrl.clone();
      url.searchParams.delete("invite");
      const res = NextResponse.redirect(url);
      res.cookies.set(ACCESS_COOKIE, token, accessCookieOptions());
      return res;
    }
    // A wrong code goes on to the unlock page, as slowly as the form does.
    if (!(await hasAccess(request.cookies.get(ACCESS_COOKIE)?.value))) {
      await new Promise((resolve) => setTimeout(resolve, WRONG_CODE_DELAY_MS));
    }
  }

  if (await hasAccess(request.cookies.get(ACCESS_COOKIE)?.value)) return NextResponse.next();

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json(ACCESS_DENIED, { status: 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = "/unlock";
  url.search = "";
  url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except Next's own files, the icon, and the unlock page and API.
  matcher: ["/((?!_next/|favicon.ico|unlock|api/unlock).*)"],
};
