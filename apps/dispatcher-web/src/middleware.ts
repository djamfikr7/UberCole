import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Middleware provides a fast cookie-presence gate for dispatcher routes.
 *
 * Signature, expiry and role are verified server-side via /api/v1/auth/me in the
 * dashboard guard (and on every API route through authorize()), not by decoding
 * an unverified JWT in Edge middleware.
 */
export function middleware(req: NextRequest) {
  const token = req.cookies.get('dispatcher_access_token')?.value;
  const isLogin = req.nextUrl.pathname.startsWith('/login');

  if (!token && !isLogin) {
    return NextResponse.redirect(new URL('/login', req.url));
  }
  if (token && isLogin) {
    return NextResponse.redirect(new URL('/', req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
