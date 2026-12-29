import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const db = vi.hoisted(() => ({ user: { findUnique: vi.fn() }, notification: { findMany: vi.fn() } }));
vi.mock('@/lib/prisma', () => ({ prisma: db }));
const generate = vi.hoisted(() => vi.fn().mockResolvedValue({ createdCount: 0 }));
vi.mock('@/server/notifications/generation.service', () => ({ checkAndGenerateNotifications: generate }));
import { POST } from '@/app/api/telegram/reminders/route';

const previous = process.env.AUTOPULSE_TELEGRAM_BRIDGE_KEY;
const key = 'dummy-test-only-bridge-key-0123456789';
const request = (body: unknown, authorization: string = `Bearer ${key}`) => new NextRequest('https://localhost/api/telegram/reminders', {
 method:'POST', headers:{authorization,'content-type':'application/json'}, body:JSON.stringify(body),
});
describe('Telegram reminders service bridge', () => {
 beforeEach(() => {vi.clearAllMocks();process.env.AUTOPULSE_TELEGRAM_BRIDGE_KEY=key;});
 afterEach(() => {if(previous===undefined)delete process.env.AUTOPULSE_TELEGRAM_BRIDGE_KEY;else process.env.AUTOPULSE_TELEGRAM_BRIDGE_KEY=previous;});
 it('fails closed without service key before touching private DB',async()=>{
  const r=await POST(request({action:'check',telegramId:'42'},'Bearer wrong'));
  expect(r.status).toBe(401);expect(db.user.findUnique).not.toHaveBeenCalled();expect(generate).not.toHaveBeenCalled();
  delete process.env.AUTOPULSE_TELEGRAM_BRIDGE_KEY;
  expect((await POST(request({action:'check',telegramId:'42'}))).status).toBe(401);
 });
 it('requires a valid ID and never returns user profile on account check',async()=>{
  expect((await POST(request({action:'check',telegramId:'42x'}))).status).toBe(400);
  expect((await POST(request({action:'check',telegramId:'42',userId:'other-user'}))).status).toBe(400);
  db.user.findUnique.mockResolvedValueOnce({id:'owner-a',locale:'pl'});
  const r=await POST(request({action:'check',telegramId:'42'}));
  expect(await r.json()).toEqual({linked:true});expect(generate).not.toHaveBeenCalled();
  expect(db.user.findUnique).toHaveBeenCalledWith({where:{telegramId:'42'},select:{id:true,locale:true}});
 });
 it('limits each query to the matching owner, unread due reminders and opaque ids',async()=>{
  db.user.findUnique.mockImplementation(({where})=>where.telegramId==='42'?Promise.resolve({id:'owner-a',locale:'pl'}):Promise.resolve(null));
  db.notification.findMany.mockResolvedValueOnce([{id:'notice-a'}]);
  const optedAt=Date.now()-10000;
  const r=await POST(request({action:'poll',subscriptions:[{telegramId:'42',optedAt},{telegramId:'99',optedAt}]}));
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({subscriptions:[{telegramId:'42',linked:true,locale:'pl',reminders:['notice-a']},{telegramId:'99',linked:false,reminders:[]}]});
  expect(db.notification.findMany).toHaveBeenCalledTimes(1);
  expect(generate).toHaveBeenCalledWith({exactFor:[{userId:'owner-a',earliest:new Date(optedAt)}],now:expect.any(Date)});
  const q=db.notification.findMany.mock.calls[0][0];
  expect(q.where.userId).toBe('owner-a');expect(q.where.vehicle).toEqual({userId:'owner-a',archivedAt:null});
  expect(q.where.readAt).toBeNull();expect(q.where.scheduledFor.gte).toEqual(new Date(optedAt));
  expect(q.select).toEqual({id:true});expect(q.take).toBe(20);
 });
 it('rejects duplicate users, future opt-in and oversized batches',async()=>{
  const s={telegramId:'42',optedAt:Date.now()};
  expect((await POST(request({action:'poll',subscriptions:[s,s]}))).status).toBe(400);
  expect((await POST(request({action:'poll',subscriptions:[{...s,optedAt:Date.now()+100000}]}))).status).toBe(400);
  expect((await POST(request({action:'poll',subscriptions:Array(11).fill(s)}))).status).toBe(400);
  expect(db.user.findUnique).not.toHaveBeenCalled();
 });
});
