import { type NextRequest, NextResponse } from "next/server";

const sessionCookie = "ladderlab_session";

/**
 * Next.js 16's name for middleware, unrelated to the `/api` reverse proxy in next.config.ts.
 * It only checks whether a session cookie exists, to route Guests and Learners; FastAPI decides
 * access.
 */
export function proxy(request: NextRequest) {
  const signedIn = request.cookies.has(sessionCookie);
  const { pathname } = request.nextUrl;

  if (pathname === "/workspace") {
    return signedIn
      ? NextResponse.redirect(new URL("/workspaces", request.url))
      : NextResponse.next();
  }
  if (signedIn) return NextResponse.next();

  const signIn = new URL("/sign-in", request.url);
  signIn.searchParams.set("next", pathname);
  return NextResponse.redirect(signIn);
}

export const config = {
  matcher: ["/account/:path*", "/workspaces/:path*", "/workspace"],
};
