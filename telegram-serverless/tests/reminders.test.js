import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {APP_URL, BRIDGE_URL, KEY, createHandler, createSweep, configureBridge} from '../tgcloud/lib/reminders.js';
const HOUR=3600000, ID='123e4567-e89b-12d3-a456-426614174000';
function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec('CREATE TABLE ap_reminder_subscriptions(tg_id TEXT PRIMARY KEY,opted_at INT,next_check INT,enabled INT NOT NULL DEFAULT 0);CREATE TABLE ap_reminder_deliveries(id INTEGER PRIMARY KEY AUTOINCREMENT,tg_id TEXT,notification_id TEXT,reserved_at INT,UNIQUE(tg_id,notification_id))');
 const db={run:async(s,p)=>({rowsAffected:Number(sqlite.prepare(s).run(p).changes)}),get:async(s,p)=>sqlite.prepare(s).get(p),all:async(s,p)=>sqlite.prepare(s).all(p)};
 const keys=new Map([[KEY,'dummy_test_key_012345678901234567890123456789']]);
 const kv={get:async k=>keys.get(k),set:async(k,v)=>keys.set(k,v)};
 const sent=[],requests=[];let current=100*HOUR,reply,fail=false,sendFail=false;
 const api={sendMessage:async msg=>{sent.push(msg);if(sendFail)throw Error('possibly sent')}};
 const fetch=async(url,input)=>{
  assert.equal(url,BRIDGE_URL);assert.equal(input.headers.Authorization,'Bearer '+keys.get(KEY));
  const body=JSON.parse(input.body);requests.push(body);
  if(fail)return {ok:false};
  return {ok:true,json:async()=>reply?await reply(body):body.action==='check'?{linked:true}:{subscriptions:body.subscriptions.map(s=>({telegramId:s.telegramId,linked:true,locale:'pl',reminders:[ID,ID]}))}};
 };
 const args={db,kv,fetch,api,now:()=>current};
 const m=(id,text,type='private',from=id)=>({chat:{id,type},from:{id:from,language_code:'en'},text});
 return {db,keys,kv,sent,requests,m,handler:createHandler(args),sweep:createSweep(args),advance:ms=>current+=ms,setReply:f=>reply=f,setFail:v=>fail=v,setSendFail:v=>sendFail=v,close:()=>sqlite.close()};
}
test('no requests or subscription on /start, groups, or spoofed sender',async()=>{
 const f=fixture();try {
  await f.handler(f.m(42,'/start'));assert.equal(f.sent[0].reply_markup.inline_keyboard[0][0].web_app.url,APP_URL);
  await f.handler(f.m(42,'/reminders_on','group'));await f.handler(f.m(42,'/reminders_on','private',43));
  assert.equal(f.requests.length,0);assert.equal((await f.sweep()).processed,0);assert.equal(f.requests.length,0);
 }finally{f.close()}
});
test('consent requires account, dedupes delivery, only uses opt-in identities, off stops polling',async()=>{
 const f=fixture();try {
  f.setReply(()=>({linked:false}));await f.handler(f.m(42,'/reminders_on'));assert.equal((await f.sweep()).processed,0);
  f.setReply(null);await f.handler(f.m(42,'/reminders_on'));await f.handler(f.m(42,'/reminders_on'));
  assert.equal((await f.sweep()).processed,1);const request=f.requests.at(-1);assert.equal(request.subscriptions.length,1);assert.equal(request.subscriptions[0].telegramId,'42');
  assert.equal(f.sent.at(-1).chat_id,42);assert.match(f.sent.at(-1).text,/Nadszedł termin/);
  f.advance(5*60000);assert.equal((await f.sweep()).processed,0);
  await f.handler(f.m(42,'/reminders_off'));const n=f.requests.length;f.advance(5*60000);assert.equal((await f.sweep()).processed,0);assert.equal(f.requests.length,n);
 }finally{f.close()}
});
test('rejects mismatched bridge responses and does not retry on ambiguous send',async()=>{
 const f=fixture();try {
  await f.handler(f.m(42,'/reminders_on'));
  f.setReply(()=>({subscriptions:[{telegramId:'99',linked:true,reminders:[ID]}]}));assert.equal((await f.sweep()).processed,0);
  f.advance(5*60000);f.setReply(null);f.setSendFail(true);assert.equal((await f.sweep()).processed,0);
  const sent=f.sent.length;f.advance(5*60000);f.setSendFail(false);assert.equal((await f.sweep()).processed,0);assert.equal(f.sent.length,sent);
 }finally{f.close()}
});
test('unconfigured bridge fails closed, config task returns no secret, deleted account unsubscribes',async()=>{
 const f=fixture();try {
  f.keys.clear();assert.deepEqual(await f.sweep(),{configured:false,processed:0});
  assert.deepEqual(await configureBridge(f.kv,{key:'not-a-key',confirm:'configure-autopulse-bridge'}),{configured:false});
  const key='different_dummy_test_01234567890123456789';assert.deepEqual(await configureBridge(f.kv,{key,confirm:'configure-autopulse-bridge'}),{configured:true});
  await f.handler(f.m(42,'/reminders_on'));f.setReply(()=>({subscriptions:[{telegramId:'42',linked:false,reminders:[]}]}));
  await f.sweep();const n=f.requests.length;f.advance(5*60000);await f.sweep();assert.equal(f.requests.length,n);
 }finally{f.close()}
});

test('opt-out during a delayed bridge check cancels pending opt-in',async()=>{
 const f=fixture();try {
  let release,started;const waiting=new Promise(resolve=>started=resolve);
  f.setReply(()=>{started();return new Promise(resolve=>release=resolve)});
  const enabling=f.handler(f.m(42,'/reminders_on'));await waiting;
  await f.handler(f.m(42,'/reminders_off'));release({linked:true});await enabling;
  const before=f.requests.length;await f.sweep();assert.equal(f.requests.length,before);
  assert.match(f.sent.at(-1).text,/disabled/);
 }finally{f.close()}
});
