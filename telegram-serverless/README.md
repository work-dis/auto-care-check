# AutoPulse Telegram Serverless

This standalone bot sidecar opens the existing Vercel application. No VPS, duplicate vehicle database, or paid service is necessary. Mini App authentication is handled by the web backend. It is not a second copy of the web application.

## Commands and privacy

- `/start`, `/help`: open AutoPulse using the Telegram Web App button. No reminder subscription is created.
- `/reminders_on`: only after Telegram sign-in linked the same account, explicitly enables additional reminders in that private chat. Prior reminders (already due before opting in) are not sent.
- `/reminders_off`: removes the schedule immediately; a message already in flight cannot be recalled.
- The 5-minute task processes up to ten due subscriptions per run and only contacts the Vercel backend for explicitly subscribed accounts. The backend generates due exact-time rules for those linked owners (excluding pre-opt-in and archived vehicle rules) before returning unread due IDs. The daily Vercel cron continues to generate routine maintenance and document notices; quiet hours still apply. The pilot sends one generic alert per batch of due, unread items; it does not transmit vehicle names, VIN, expense details, title or notes. Users view content inside their authenticated app. Current email or in-app delivery remains unchanged. Each item is reserved before issuing the message; ambiguous failures intentionally do not retry. A reserved message may be lost, while the complete notification remains in the app. Next run retries a failed bridge poll. A deleted/unlinked account is unsubscribed automatically. It only requests reminders scheduled within the past 24 hours, and removes local dedupe records after seven days.

## Operator deployment (not done by tests)

1. Restore the existing PostgreSQL connection. Verify AutoPulse's deployed `/api/health`, and deploy the reviewed auth/bridge code from the existing repository.
2. Generate a unique 32–128-character high-entropy URL-safe bridge key (e.g. 32 random bytes base64url). Set `AUTOPULSE_TELEGRAM_BRIDGE_KEY` in Vercel production only; never `NEXT_PUBLIC_*`, logs, repo, chat or a client-side file. Redistribute no Bot API token. The key is different from any auth, cron or other app secret.
3. Link the correct existing bot `@autochecklbot` through its official CLI Access, without exposing credentials. Fetch current cloud revision and review differences before pushing; never reset unrelated code. The minimum delta is new handlers/task/schema. `tgcloud migrate --dry-run`, then `tgcloud migrate --safe`; review no destructive changes. `tgcloud push` only after review. Note schedule and handler changes should not override unrelated existing production bot logic without an explicit decision.
4. With authorized operator CLI, invoke `tasks/configureBridge` once using `{"confirm":"configure-autopulse-bridge","key":"<same secret>"}`. Pass through a secure local variable/file as appropriate, not a literal command history or output. The task stores only in bot KV and returns `{configured:true}`. Rotate later by coordinating Vercel and bot KV. Until configured, cron does no external work.
5. Set the BotFather Main App and menu URL to `https://auto-care-check.vercel.app/login?telegram=1` (exact origin and path), if not set already. A web app launch is needed for signed initData; ordinary web browser visits stay authenticated by the existing site login. Test on a real Telegram account: no subscription on /start, sign in, enable, create a due test notice in the account, receive once, disable and verify no new notification. Never use another user's private account or enable real notifications without their consent.

## Tests

`npm test` in this folder uses Node >=22 and an in-memory SQLite stand-in plus mock SDK calls. The root repo's `src/__tests__/telegram-reminders.test.ts` verifies the bridge with a mocked Prisma client. Neither contacts any live user or service.
