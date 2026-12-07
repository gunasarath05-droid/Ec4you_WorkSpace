import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "ec4u_member";

export function middleware(req: NextRequest) {
  const signedIn = Boolean(req.cookies.get(SESSION_COOKIE)?.value);
  const { pathname } = req.nextUrl;

  // /login itself decides whether the session is still valid (a member may have been blocked or
  // removed), so a stale cookie can't bounce between /login and /meeting forever.
  if (pathname !== "/login" && !signedIn) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/meeting/:path*", "/dashboard/:path*", "/team-tasks/:path*", "/self-report/:path*", "/admin/:path*", "/attendance/:path*", "/chat/:path*", "/notifications/:path*", "/content/:path*"],
};
