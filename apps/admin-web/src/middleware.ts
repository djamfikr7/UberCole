import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';

/**
 * Middleware to protect dashboard routes — redirects to /login if no token.
 * Note: middleware only checks token existence. Real auth check happens client-side
 * via API call to /auth/me.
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
  matcher: ['/((?!api|_next/static|_next/image).*)'],
};
