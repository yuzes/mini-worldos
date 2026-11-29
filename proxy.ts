import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, ACCESS_DENIED, hasAccess } from "@/lib/access";

// Runs before every page and API route except the ones in `matcher` below.
// Without a valid access cookie: pages redirect to /unlock, APIs get a 401.
// The API routes check again themselves; this is the first line only.
export async function proxy(request: NextRequest) {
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
