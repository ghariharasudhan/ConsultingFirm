import { NextResponse, type NextRequest } from "next/server";

// Cheap first gate: no session cookie → login. The backend still authorises
// every API call; this only avoids rendering a protected shell for nobody.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("cf_session")) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/portal/:path*", "/work/:path*"] };
