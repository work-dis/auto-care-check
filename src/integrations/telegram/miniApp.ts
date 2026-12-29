import crypto from 'node:crypto';
import type { TelegramLoginData } from './loginWidget';

// Telegram's production key is a public verification key, not a credential.
// See https://core.telegram.org/bots/webapps#validating-data-for-third-party-use
export const AUTOPULSE_TELEGRAM_BOT_ID = '8823159134';
const TELEGRAM_PUBLIC_KEY = 'e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';
const MAX_AGE_SECONDS = 10 * 60;

type VerifyOptions = {
  now?: Date;
  maxAgeSeconds?: number;
  botId?: string;
  // Injectable only by explicit callers, not from end-user data; used by isolated tests.
  publicKeyHex?: string;
  botToken?: string;
};

function optionalText(value: unknown, length = 100): string | undefined {
  if (typeof value !== 'string') return undefined;
  const safe = value.normalize('NFKC').replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, length);
  return safe || undefined;
}

function safePhotoUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2048) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Validate a raw Telegram.WebApp.initData string. Never trust initDataUnsafe. */
export function verifyTelegramMiniApp(
  initData: string,
  options: VerifyOptions = {},
): TelegramLoginData | null {
  if (typeof initData !== 'string' || initData.length === 0 || initData.length > 8192) return null;
  const botId = options.botId ?? AUTOPULSE_TELEGRAM_BOT_ID;
  if (!/^[1-9][0-9]{0,15}$/.test(botId)) return null;

  try {
    const params = new URLSearchParams(initData);
    const seen = new Set<string>();
    for (const [key, value] of params) {
      // Reject ambiguous canonical fields, duplicate parameters and line separators.
      if (seen.has(key) || !/^[a-zA-Z0-9_]+$/.test(key) || /[\r\n]/.test(value)) return null;
      seen.add(key);
    }
    const auth = params.get('auth_date');
    if (!auth || !/^\d{1,12}$/.test(auth)) return null;
    const authDate = Number(auth);
    const now = Math.floor((options.now ?? new Date()).getTime() / 1000);
    if (!Number.isSafeInteger(authDate) || authDate > now + 30 || now - authDate > (options.maxAgeSeconds ?? MAX_AGE_SECONDS)) return null;

    // Telegram signs the verification string including the exact target bot ID.
    // Prefer third-party Ed25519 so a server does not need the bot's secret.
    const signature = params.get('signature');
    const dataCheckString = [...params.entries()]
      .filter(([key]) => key !== 'hash' && key !== 'signature')
      .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([key, value]) => `${key}=${value}`)
      .join('\n');
    if (signature !== null) {
      if (!/^[A-Za-z0-9_-]{86}(?:==)?$/.test(signature)) return null;
      const signatureBuffer = Buffer.from(signature, 'base64url');
      if (signatureBuffer.length !== 64 || signatureBuffer.toString('base64url') !== signature.replace(/=+$/, '')) return null;
      const publicKeyHex = options.publicKeyHex ?? TELEGRAM_PUBLIC_KEY;
      if (!/^[a-fA-F0-9]{64}$/.test(publicKeyHex)) return null;
      const key = crypto.createPublicKey({
        key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(publicKeyHex, 'hex')]),
        format: 'der',
        type: 'spki',
      });
      if (!crypto.verify(null, Buffer.from(`${botId}:WebAppData\n${dataCheckString}`), key, signatureBuffer)) return null;
    } else {
      // Older clients without a signature can use Telegram's official bot-specific
      // HMAC only if the existing bot token belongs to this exact app.
      const hash = params.get('hash');
      const botToken = options.botToken;
      if (!hash || !/^[a-f0-9]{64}$/i.test(hash) || !botToken?.startsWith(botId + ':')) return null;
      const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
      const expected = crypto.createHmac('sha256', secret).update(dataCheckString).digest();
      if (!crypto.timingSafeEqual(Buffer.from(hash, 'hex'), expected)) return null;
    }

    const rawUser = params.get('user');
    if (!rawUser) return null;
    const user = JSON.parse(rawUser);
    if (!user || typeof user !== 'object' || Array.isArray(user) || !Number.isSafeInteger(user.id) || user.id <= 0 || user.id >= 2 ** 52 || user.is_bot === true) return null;

    return {
      id: String(user.id),
      auth_date: auth,
      first_name: optionalText(user.first_name),
      last_name: optionalText(user.last_name),
      username: optionalText(user.username, 32),
      photo_url: safePhotoUrl(user.photo_url),
    };
  } catch {
    return null;
  }
}
