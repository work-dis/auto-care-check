import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { signToken } from '@/lib/jwt';
import { telegramAuthSchema } from '@/lib/validation';
import { verifyTelegramLoginWidget } from '@/integrations/telegram/loginWidget';
import { verifyTelegramMiniApp } from '@/integrations/telegram/miniApp';
import { z } from 'zod';
import { consumeRateLimit, getRequestIdentity } from '@/server/shared/rateLimit';

const loginSchema = telegramAuthSchema.extend({
  initData: z.string().min(1).max(8192),
  mode: z.enum(['widget', 'mini-app']).default('widget'),
});

export async function POST(request: NextRequest) {
  try {
    // All login requests are same-origin JSON; never allow an embedded form to
    // replace an existing session from another origin.
    const origin = request.headers.get('origin');
    if ((origin && origin !== request.nextUrl.origin) ||
        request.headers.get('sec-fetch-site') === 'cross-site') {
      return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Запрос с другого сайта запрещён' } }, { status: 403 });
    }
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
      return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'Требуется JSON' } }, { status: 400 });
    }
    const rateLimit = await consumeRateLimit(`telegram:${getRequestIdentity(request)}`, {
      limit: 10,
      windowMs: 10 * 60 * 1000,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: { code: 'RATE_LIMITED', message: 'Слишком много попыток входа' } },
        { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } },
      );
    }
    const body = await request.json().catch(() => null);
    const validation = loginSchema.safeParse(body);

    if (!validation.success) {
      const fieldErrors: Record<string, string> = {};
      validation.error.issues.forEach((issue) => {
        const field = issue.path[0] as string;
        fieldErrors[field] = issue.message;
      });
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Отсутствуют данные Telegram', fieldErrors } },
        { status: 400 }
      );
    }

    const { initData, mode } = validation.data;
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (mode === 'widget' && !botToken) {
      return NextResponse.json(
        { error: { code: 'SERVER_CONFIG', message: 'Telegram Bot Token не настроен' } },
        { status: 500 }
      );
    }

    // Distinct verification protocols; never fall back from invalid Mini App
    // data to the Login Widget protocol. Modern Mini Apps need no secret.
    const telegramData = mode === 'mini-app'
      ? verifyTelegramMiniApp(initData, { botToken })
      : verifyTelegramLoginWidget(initData, botToken!);
    if (!telegramData) {
      return NextResponse.json(
        { error: { code: 'INVALID_TELEGRAM_DATA', message: 'Недействительные данные Telegram' } },
        { status: 401 }
      );
    }

    const telegramId = telegramData.id;
    if (!telegramId) {
      return NextResponse.json(
        { error: { code: 'INVALID_TELEGRAM_DATA', message: 'Отсутствует ID пользователя Telegram' } },
        { status: 401 }
      );
    }

    const firstName = telegramData.first_name || '';
    const lastName = telegramData.last_name || '';
    const photoUrl = telegramData.photo_url || null;
    const name = [firstName, lastName].filter(Boolean).join(' ').trim() || `Telegram User ${telegramId}`;

    // Find or create user by telegramId
    let user = await prisma.user.findUnique({
      where: { telegramId },
    });

    if (!user) {
      // Create new user with telegram login
      const username = `tg_${telegramId}`;

      // Check if username somehow already exists (collision edge case)
      const existingByUsername = await prisma.user.findUnique({ where: { username } });
      if (existingByUsername) {
        // A concurrent valid login may have already created this same ID.
        // Never attach someone else's existing username account.
        if (existingByUsername.telegramId !== telegramId) {
          return NextResponse.json(
            { error: { code: 'USERNAME_COLLISION', message: 'Конфликт при создании пользователя' } },
            { status: 409 }
          );
        }
        user = existingByUsername;
      }

      if (!user) {
      try {
        user = await prisma.user.create({
          data: {
            username,
            name,
            telegramId,
            telegramAvatarUrl: photoUrl,
          },
        });
      } catch (error) {
        if (typeof error !== 'object' || error === null || !('code' in error) || error.code !== 'P2002') throw error;
        user = await prisma.user.findUnique({ where: { telegramId } });
        if (!user) {
          return NextResponse.json(
            { error: { code: 'USERNAME_COLLISION', message: 'Конфликт при создании пользователя' } },
            { status: 409 },
          );
        }
      }
      }
    } else {
      // Update existing user's avatar if provided
      if (photoUrl && photoUrl !== user.telegramAvatarUrl) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { telegramAvatarUrl: photoUrl },
        });
      }
    }

    const token = signToken({
      userId: user.id,
      username: user.username,
      sessionVersion: user.sessionVersion,
    });

    const response = NextResponse.json({
      user: { id: user.id, username: user.username, name: user.name, telegramAvatarUrl: user.telegramAvatarUrl },
    });

    // Set JWT cookie (same as login route)
    response.cookies.set('auth_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60, // 7 days
    });

    return response;
  } catch (error) {
    console.error('Telegram auth failed:', error instanceof Error ? error.name : 'UnknownError');
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: 'Ошибка сервера при входе через Telegram' } },
      { status: 500 }
    );
  }
}
