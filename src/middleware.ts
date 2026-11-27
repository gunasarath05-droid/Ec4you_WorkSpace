import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "ec4u_member";

export function middleware(req: NextRequest) {
  const signedIn = Boolean(req.cookies.get(SESSION_COOKIE)?.value);
  const { pathname } = req.nextUrl;

  if (pathname === "/login" && signedIn) {
    return NextResponse.redirect(new URL("/meeting", req.url));
  }
  if (pathname !== "/login" && !signedIn) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/meeting/:path*", "/dashboard/:path*", "/team-tasks/:path*", "/self-report/:path*"],
};
