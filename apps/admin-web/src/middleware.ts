import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Middleware provides a fast cookie-presence gate for dashboard routes.
 *
 * It deliberately does NOT trust the JWT payload: base64-decoding an unverified
 * `role` claim is forgeable. Actual signature/expiry/role enforcement happens
 * server-side via /api/v1/auth/me in the dashboard auth guard (and on every API
 * route through authorize(['ADMIN'])).
 */
export function middleware(req: NextRequest) {
  const token = req.cookies.get('access_token')?.value;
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
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|forbidden|.*\\..*).*)'],
};
