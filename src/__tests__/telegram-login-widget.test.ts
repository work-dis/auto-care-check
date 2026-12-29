import crypto from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { verifyToken } from '@/lib/jwt';

const mocks = vi.hoisted(() => ({ findUnique: vi.fn(), create: vi.fn(), update: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { user: mocks } }));
vi.mock('@/server/shared/rateLimit', () => ({ consumeRateLimit: async () => ({ allowed: true, retryAfterSeconds: 0 }), getRequestIdentity: () => 'synthetic-request' }));
import { verifyTelegramLoginWidget } from '@/integrations/telegram/loginWidget';

function signedPayload(
  data: Record<string, string>,
  token = '123456:test-token',
) {
  const params = new URLSearchParams(data);
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secret = crypto.createHash('sha256').update(token).digest();
  params.set('hash', crypto.createHmac('sha256', secret).update(dataCheckString).digest('hex'));
  return { payload: params.toString(), token };
}

describe('Telegram Login Widget verification', () => {
  const now = new Date('2026-07-24T12:00:00Z');
  const authDate = String(Math.floor(now.getTime() / 1000) - 60);

  it('accepts a valid fresh Login Widget payload', () => {
    const signed = signedPayload({ id: '42', first_name: 'Miko', auth_date: authDate });
    expect(verifyTelegramLoginWidget(signed.payload, signed.token, { now })).toMatchObject({
      id: '42',
      first_name: 'Miko',
    });
  });

  it('rejects a tampered payload', () => {
    const signed = signedPayload({ id: '42', first_name: 'Miko', auth_date: authDate });
    expect(
      verifyTelegramLoginWidget(signed.payload.replace('Miko', 'Mallory'), signed.token, { now }),
    ).toBeNull();
  });

  it('rejects an expired payload', () => {
    const signed = signedPayload({
      id: '42',
      auth_date: String(Math.floor(now.getTime() / 1000) - 3600),
    });
    expect(verifyTelegramLoginWidget(signed.payload, signed.token, { now })).toBeNull();
  });
});

describe('Telegram Mini App verification (synthetic key)', () => {
  const now = new Date('2026-07-24T12:00:00Z');
  const botId = '8823159134';
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const publicKeyHex = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex');
  const auth = String(Math.floor(now.getTime() / 1000) - 60);
  const user = JSON.stringify({ id: 4000000000000, first_name: 'Nikolay', username: 'test_user' });
  const signMiniApp = (overrides: Record<string, string> = {}, audience = botId) => {
    const params = new URLSearchParams({ auth_date: auth, user, query_id: 'synthetic-query', ...overrides });
    const check = [...params.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, value]) => `${key}=${value}`).join('\n');
    params.set('signature', crypto.sign(null, Buffer.from(`${audience}:WebAppData\n${check}`), privateKey).toString('base64url'));
    // A real Telegram launch provides both the bot HMAC and official signature.
    params.set('hash', 'a'.repeat(64));
    return params.toString();
  };
  const opts = { now, botId, publicKeyHex };

  it('accepts fresh Ed25519 data without a bot secret and maps the signed identity', async () => {
    const { verifyTelegramMiniApp } = await import('@/integrations/telegram/miniApp');
    expect(verifyTelegramMiniApp(signMiniApp(), opts)).toMatchObject({
      id: '4000000000000',
      first_name: 'Nikolay',
      username: 'test_user',
    });
  });
  it('rejects tampering and signed data for a different bot', async () => {
    const { verifyTelegramMiniApp } = await import('@/integrations/telegram/miniApp');
    expect(verifyTelegramMiniApp(signMiniApp().replace('Nikolay', 'Mallory'), opts)).toBeNull();
    expect(verifyTelegramMiniApp(signMiniApp({}, '12345'), opts)).toBeNull();
    expect(verifyTelegramMiniApp(signMiniApp(), { now, botId })).toBeNull(); // synthetic key is not production
  });
  it('rejects duplicate or newline-injected fields and invalid user ID', async () => {
    const { verifyTelegramMiniApp } = await import('@/integrations/telegram/miniApp');
    expect(verifyTelegramMiniApp(signMiniApp() + '&auth_date=' + auth, opts)).toBeNull();
    expect(verifyTelegramMiniApp(signMiniApp({ query_id: 'a\nb=1' }), opts)).toBeNull();
    expect(verifyTelegramMiniApp(signMiniApp({ user: JSON.stringify({ id: '4000000000000' }) }), opts)).toBeNull();
  });
  it('rejects stale and future payloads', async () => {
    const { verifyTelegramMiniApp } = await import('@/integrations/telegram/miniApp');
    expect(verifyTelegramMiniApp(signMiniApp({ auth_date: String(Number(auth) - 3600) }), opts)).toBeNull();
    expect(verifyTelegramMiniApp(signMiniApp({ auth_date: String(Number(auth) + 3600) }), opts)).toBeNull();
  });
  it('accepts legacy official Mini App HMAC only for our bot and never after bad signature', async () => {
    const { verifyTelegramMiniApp } = await import('@/integrations/telegram/miniApp');
    const token = botId + ':synthetic-test-only';
    const params = new URLSearchParams({ user, auth_date: auth, query_id: 'legacy' });
    const check = [...params.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, value]) => `${key}=${value}`).join('\n');
    const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
    params.set('hash', crypto.createHmac('sha256', secret).update(check).digest('hex'));
    expect(verifyTelegramMiniApp(params.toString(), { now, botToken: token })).toMatchObject({ id: '4000000000000' });
    expect(verifyTelegramMiniApp(params.toString(), { now })).toBeNull();
    expect(verifyTelegramMiniApp(params.toString(), { now, botToken: '12345:synthetic-test-only' })).toBeNull();
    params.set('signature', 'a'.repeat(86));
    expect(verifyTelegramMiniApp(params.toString(), { now, botToken: token })).toBeNull();
  });
});

describe('Telegram authentication API with mocked storage and synthetic signed identities', () => {
  const mockBotToken = '8823159134:synthetic-test-only';
  const originalToken = process.env.TELEGRAM_BOT_TOKEN;
  const endpoint = 'https://autopulse.example/api/auth/telegram';
  function miniAppPayload(id: number) {
    const params = new URLSearchParams({
      auth_date: String(Math.floor(Date.now() / 1000)),
      user: JSON.stringify({ id, first_name: 'Synthetic' }),
    });
    const data = [...params.entries()].map(([key, value]) => `${key}=${value}`).sort().join('\n');
    const secret = crypto.createHmac('sha256', 'WebAppData').update(mockBotToken).digest();
    params.set('hash', crypto.createHmac('sha256', secret).update(data).digest('hex'));
    return params.toString();
  }
  function request(body: Record<string, unknown>, origin = 'https://autopulse.example') {
    return new NextRequest(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify(body),
    });
  }
  afterEach(() => {
    if (originalToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = originalToken;
    vi.resetAllMocks();
  });

  it('creates a cookie session for the verified user, not a supplied username or user ID', async () => {
    process.env.TELEGRAM_BOT_TOKEN = mockBotToken;
    mocks.findUnique.mockResolvedValue(null);
    mocks.create.mockResolvedValue({ id: 'database-user-42', username: 'tg_42', name: 'Synthetic', sessionVersion: 0 });
    const { POST } = await import('@/app/api/auth/telegram/route');
    const response = await POST(request({ mode: 'mini-app', initData: miniAppPayload(42), telegramId: '99', username: 'other' }));
    expect(response.status).toBe(200);
    expect(mocks.create).toHaveBeenCalledWith({ data: expect.objectContaining({ telegramId: '42', username: 'tg_42' }) });
    const cookie = response.cookies.get('auth_token');
    expect(cookie).toBeDefined();
    expect(cookie?.httpOnly).toBe(true);
    expect(verifyToken(cookie!.value)).toMatchObject({ userId: 'database-user-42', username: 'tg_42' });
  });

  it('rejects attacks without looking up or creating an account', async () => {
    process.env.TELEGRAM_BOT_TOKEN = mockBotToken;
    const { POST } = await import('@/app/api/auth/telegram/route');
    const tampered = miniAppPayload(42).replace('Synthetic', 'Mallory');
    expect((await POST(request({ mode: 'mini-app', initData: tampered }))).status).toBe(401);
    expect((await POST(request({ mode: 'widget', initData: miniAppPayload(42) }))).status).toBe(401);
    expect((await POST(request({ mode: 'mini-app', initData: miniAppPayload(42) }, 'https://evil.example'))).status).toBe(403);
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('does not link a matching username belonging to another account', async () => {
    process.env.TELEGRAM_BOT_TOKEN = mockBotToken;
    mocks.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'existing', username: 'tg_42', telegramId: null });
    const { POST } = await import('@/app/api/auth/telegram/route');
    expect((await POST(request({ mode: 'mini-app', initData: miniAppPayload(42) }))).status).toBe(409);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('retains existing Login Widget authentication for prior users', async () => {
    process.env.TELEGRAM_BOT_TOKEN = mockBotToken;
    mocks.findUnique.mockResolvedValue({ id: 'existing', username: 'tg_42', telegramId: '42', sessionVersion: 2 });
    const { POST } = await import('@/app/api/auth/telegram/route');
    const widget = signedPayload({ id: '42', first_name: 'Synthetic', auth_date: String(Math.floor(Date.now() / 1000)) }, mockBotToken);
    const response = await POST(request({ initData: widget.payload }));
    expect(response.status).toBe(200);
    expect(verifyToken(response.cookies.get('auth_token')!.value)).toMatchObject({ userId: 'existing', sessionVersion: 2 });
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
