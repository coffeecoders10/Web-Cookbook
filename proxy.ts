import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/cookie";

/**
 * Optimistic redirect only. The signature is verified by requireUser() wherever
 * data is read or written.
 */
export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  // The worked example is for anyone to try; saving it still needs an account.
  const example = pathname === "/recipes/new" && searchParams.has("example");
  if (example || request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // Browsing is open to everyone; only writing needs an account.
  matcher: ["/recipes/new", "/recipes/:id/edit"],
};
