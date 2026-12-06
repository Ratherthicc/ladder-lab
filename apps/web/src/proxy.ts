import { type NextRequest, NextResponse } from "next/server";

/**
 * Next.js 16's name for middleware, unrelated to the `/api` reverse proxy in next.config.ts.
 * It only checks that a session cookie exists, to send guests to sign-in; FastAPI decides access.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has("ladderlab_session")) return NextResponse.next();

  const signIn = new URL("/sign-in", request.url);
  signIn.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(signIn);
}

export const config = {
  matcher: ["/account/:path*"],
};
