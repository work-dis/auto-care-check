import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/jwt';

const PUBLIC_PAGE_ROUTES = new Set(['/login', '/register']);
const PUBLIC_API_PREFIXES = ['/api/auth/login', '/api/auth/register', '/api/auth/telegram', '/api/health'];
const CRON_ROUTE = '/api/cron/notifications';

function isPublicApiRoute(pathname: string) {
  return PUBLIC_API_PREFIXES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

function isStaticAsset(pathname: string) {
  return (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/static') ||
    pathname === '/favicon.ico' ||
    pathname.includes('.')
  );
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isStaticAsset(pathname)) {
    return NextResponse.next();
  }

  const token = request.cookies.get('auth_token')?.value;
  let hasSession = false;

  if (token) {
    try {
      const payload = verifyToken(token);
      hasSession = !!payload;
    } catch {
      hasSession = false;
    }
  }

  if (PUBLIC_PAGE_ROUTES.has(pathname)) {
    // Telegram's entry always revalidates the signed identity. A prior
    // browser cookie must never decide who is signed in to the Mini App.
    if (pathname === '/login' && request.nextUrl.searchParams.get('telegram') === '1') {
      return NextResponse.next();
    }
    if (hasSession) {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }

    if (token) {
      const response = NextResponse.next();
      response.cookies.delete('auth_token');
      response.cookies.delete('auth_user_id');
      return response;
    }

    return NextResponse.next();
  }

  if (pathname.startsWith('/api/')) {
    if (
      pathname === CRON_ROUTE &&
      process.env.CRON_SECRET &&
      request.headers.get('authorization') === `Bearer ${process.env.CRON_SECRET}`
    ) {
      return NextResponse.next();
    }
    // This single server-to-server handler enforces its own dedicated bearer
    // credential. Other private APIs still require a browser session.
    if ((pathname === '/api/telegram/reminders' && request.method === 'POST') ||
        isPublicApiRoute(pathname) || hasSession) {
      return NextResponse.next();
    }

    return NextResponse.json(
      {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Требуется авторизация',
        },
      },
      { status: 401 }
    );
  }

  if (pathname === '/') {
    return NextResponse.next();
  }

  if (!hasSession) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', `${pathname}${search}`);
    const response = NextResponse.redirect(loginUrl);
    if (token) {
      response.cookies.delete('auth_token');
      response.cookies.delete('auth_user_id');
    }
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
