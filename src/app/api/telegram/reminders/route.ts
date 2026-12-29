import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { checkAndGenerateNotifications } from '@/server/notifications/generation.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BATCH = 10;
const MAX_LOOKBACK_MS = 24 * 60 * 60 * 1000;
const telegramId = z.string().regex(/^[1-9]\d{0,15}$/).refine((value) => Number.isSafeInteger(Number(value)));
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('check'), telegramId }).strict(),
  z.object({ action: z.literal('poll'), subscriptions: z.array(z.object({
    telegramId, optedAt: z.number().int().nonnegative().safe(),
  }).strict()).min(1).max(MAX_BATCH) }).strict(),
]);
const headers = { 'Cache-Control': 'no-store' };
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers });

function authorized(header: string | null) {
  const secret = process.env.AUTOPULSE_TELEGRAM_BRIDGE_KEY;
  if (!secret || secret.length < 32 || !header?.startsWith('Bearer ') || header.length > 300) return false;
  const digest = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(digest(header.slice(7)), digest(secret));
}

/** Dedicated bot service-to-service endpoint. Not a user-auth endpoint. Never returns user content. */
export async function POST(request: NextRequest) {
  if (!authorized(request.headers.get('authorization'))) return reply({ error: 'UNAUTHORIZED' }, 401);
  try {
    const body = await request.text();
    if (body.length > 4096) return reply({ error: 'BAD_REQUEST' }, 400);
    const parsed = input.safeParse(JSON.parse(body));
    if (!parsed.success) return reply({ error: 'BAD_REQUEST' }, 400);
    const findUser = (id: string) => prisma.user.findUnique({
      where: { telegramId: id }, select: { id: true, locale: true },
    });
    if (parsed.data.action === 'check') {
      const user = await findUser(parsed.data.telegramId);
      return reply({ linked: Boolean(user) });
    }
    const { subscriptions } = parsed.data;
    if (new Set(subscriptions.map((s) => s.telegramId)).size !== subscriptions.length) return reply({ error: 'BAD_REQUEST' }, 400);
    const now = new Date();
    if (subscriptions.some((s) => s.optedAt > now.getTime() + 30_000)) return reply({ error: 'BAD_REQUEST' }, 400);
    const linked = await Promise.all(subscriptions.map(async ({ telegramId: id, optedAt }) => ({
      id, user: await findUser(id), earliest: new Date(Math.max(optedAt, now.getTime() - MAX_LOOKBACK_MS)),
    })));
    // Only opted-in, linked owners can cause exact-time generation. Keep the
    // daily cron for ordinary maintenance and document rules. Do not block
    // delivery of existing notices if generation temporarily fails.
    const exactFor = linked.flatMap(({ user, earliest }) => user ? [{ userId: user.id, earliest }] : []);
    if (exactFor.length) {
      try { await checkAndGenerateNotifications({ exactFor, now }); }
      catch { console.warn('AutoPulse exact reminder generation temporarily unavailable'); }
    }
    const result = await Promise.all(linked.map(async ({ id, user, earliest }) => {
      if (!user) return { telegramId: id, linked: false, reminders: [] };
      // Preserve current notification channels. Telegram is an optional additional unread reminder signal.
      // scheduledFor determines both quiet-hours handling and whether the reminder is due.
      const records = await prisma.notification.findMany({
        where: {
          userId: user.id, vehicle: { userId: user.id, archivedAt: null }, readAt: null,
          status: { in: ['pending', 'processing', 'sent'] },
          scheduledFor: { gte: earliest, lte: now },
          OR: [{ reminderRuleId: null }, { reminderRule: {
            isEnabled: true,
            OR: [{ triggerType: { not: 'exact_datetime' } }, { scheduledAt: { gte: earliest } }],
          } }],
        },
        orderBy: [{ scheduledFor: 'desc' }, { id: 'asc' }], take: 20,
        select: { id: true },
      });
      // Never send vehicle names, VIN, profile name, freeform notes or message content to the bridge.
      return {
        telegramId: id, linked: true,
        locale: ['ru', 'pl', 'en', 'de'].includes(user.locale) ? user.locale : 'ru',
        reminders: records.map((r) => r.id),
      };
    }));
    return reply({ subscriptions: result });
  } catch (error) {
    if (error instanceof SyntaxError) return reply({ error: 'BAD_REQUEST' }, 400);
    // Do not log request content or credentials; retry gracefully on the next bot poll.
    return reply({ error: 'UNAVAILABLE' }, 503);
  }
}
