import { table, text, integer, index, uniqueIndex } from 'sdk/db';

// Explicit private-chat opt-in. No vehicle, financial or login data stored here.
export const subscriptions = table('ap_reminder_subscriptions', {
  tgId: text('tg_id').primaryKey(),
  optedAt: integer('opted_at').notNull(),
  nextCheck: integer('next_check').notNull(),
  enabled: integer('enabled').notNull().default(0),
}, (t) => ({ due: index('ap_reminder_subscriptions_due').on(t.nextCheck) }));
export const deliveries = table('ap_reminder_deliveries', {
  id: integer('id').primaryKey({autoIncrement:true}),
  tgId: text('tg_id').notNull(),
  notificationId: text('notification_id').notNull(),
  reservedAt: integer('reserved_at').notNull(),
}, (t) => ({ once: uniqueIndex('ap_reminder_delivery_once').on(t.tgId,t.notificationId), age: index('ap_reminder_delivery_age').on(t.reservedAt) }));
