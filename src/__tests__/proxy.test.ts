import { afterEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from '@/proxy';
import { signToken } from '@/lib/jwt';

describe('Proxy authorization contract', () => {
  const previousSecret = process.env.CRON_SECRET;

  afterEach(() => {
    process.env.CRON_SECRET = previousSecret;
  });

  it('rejects anonymous private API calls', () => {
    const response = proxy(new NextRequest('http://localhost/api/vehicles'));
    expect(response.status).toBe(401);
  });

  it('only routes the exact POST Telegram reminder bridge to its own authorization', () => {
    expect(proxy(new NextRequest('http://localhost/api/telegram/reminders', { method: 'POST' })).status).toBe(200);
    expect(proxy(new NextRequest('http://localhost/api/telegram/reminders')).status).toBe(401);
    expect(proxy(new NextRequest('http://localhost/api/telegram/reminders/other', { method: 'POST' })).status).toBe(401);
  });

  it('forces reauthentication at the Telegram entry even with an existing valid cookie', () => {
    const cookie = 'auth_token=' + signToken({ userId: 'old-user', username: 'old', sessionVersion: 0 });
    expect(proxy(new NextRequest('http://localhost/login?telegram=1', { headers: { cookie } })).status).toBe(200);
    expect(proxy(new NextRequest('http://localhost/login', { headers: { cookie } })).status).toBe(307);
  });

  it('accepts the cron bearer secret', () => {
    process.env.CRON_SECRET = 'test-cron-secret';
    const response = proxy(
      new NextRequest('http://localhost/api/cron/notifications', {
        headers: { authorization: 'Bearer test-cron-secret' },
      }),
    );
    expect(response.status).toBe(200);
  });

  it('rejects an invalid cron bearer secret', () => {
    process.env.CRON_SECRET = 'test-cron-secret';
    const response = proxy(
      new NextRequest('http://localhost/api/cron/notifications', {
        headers: { authorization: 'Bearer wrong' },
      }),
    );
    expect(response.status).toBe(401);
  });
});
