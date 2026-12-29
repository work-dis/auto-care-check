export const APP_URL = 'https://auto-care-check.vercel.app/login?telegram=1';
export const BRIDGE_URL = 'https://auto-care-check.vercel.app/api/telegram/reminders';
export const KEY = 'autopulse:reminders:bridge-key';
const FIVE_MINUTES = 5 * 60 * 1000;
const WEEK = 7 * 24 * 60 * 60 * 1000;
const MAX_POLL = 10;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validId = id => typeof id === 'string' && /^[1-9]\d{0,15}$/.test(id) && Number.isSafeInteger(Number(id));
const lang = value => ['ru','pl','en','de'].includes(String(value||'').split('-')[0]) ? String(value).split('-')[0] : 'ru';
const copy = {
 ru:{open:'Открыть AutoPulse',start:'AutoPulse — автомобильный бортжурнал.\nОткройте приложение, чтобы вести пробег, обслуживание и расходы.\n/reminders_on — включить личные напоминания\n/reminders_off — отключить',on:'Напоминания включены. Новые непрочитанные уведомления будут приходить сюда.',off:'Напоминания отключены.',link:'Сначала войдите в AutoPulse через Telegram, затем повторите /reminders_on.',error:'Напоминания пока недоступны. Попробуйте позже.',due:'AutoPulse · Наступил срок одного или нескольких напоминаний. Проверьте журнал.'},
 pl:{open:'Otwórz AutoPulse',start:'AutoPulse — dziennik samochodu.\nOtwórz aplikację, aby zapisywać przebieg, serwis i wydatki.\n/reminders_on — włącz przypomnienia\n/reminders_off — wyłącz',on:'Przypomnienia włączone. Nowe nieprzeczytane powiadomienia będą przychodzić tutaj.',off:'Przypomnienia wyłączone.',link:'Najpierw zaloguj się do AutoPulse przez Telegram, a następnie użyj /reminders_on.',error:'Przypomnienia są chwilowo niedostępne. Spróbuj później.',due:'AutoPulse · Nadszedł termin co najmniej jednego przypomnienia. Sprawdź dziennik.'},
 en:{open:'Open AutoPulse',start:'AutoPulse — your vehicle logbook.\nOpen the app to track mileage, maintenance and expenses.\n/reminders_on — enable personal reminders\n/reminders_off — disable',on:'Reminders enabled. New unread alerts will arrive here.',off:'Reminders disabled.',link:'Sign in to AutoPulse via Telegram first, then use /reminders_on.',error:'Reminders are temporarily unavailable. Please try again later.',due:'AutoPulse · One or more reminders are due. Check your logbook.'},
 de:{open:'AutoPulse öffnen',start:'AutoPulse — dein Fahrzeugtagebuch.\nÖffne die App, um Kilometerstand, Wartung und Kosten zu erfassen.\n/reminders_on — Erinnerungen aktivieren\n/reminders_off — deaktivieren',on:'Erinnerungen aktiviert. Neue ungelesene Hinweise kommen hier an.',off:'Erinnerungen deaktiviert.',link:'Melde dich zuerst über Telegram bei AutoPulse an und nutze danach /reminders_on.',error:'Erinnerungen sind vorübergehend nicht verfügbar. Versuche es später erneut.',due:'AutoPulse · Eine oder mehrere Erinnerungen sind fällig. Prüfe dein Fahrzeugtagebuch.'},
};
function text(locale,key){return copy[lang(locale)][key]}
const params = obj => Object.fromEntries(Object.entries(obj).map(([k,v])=>[':'+k,v]));
function store(db){return {
 run:(sql,arg={})=>db.run(sql,params(arg)),
 get:(sql,arg={})=>db.get(sql,params(arg)),
 all:(sql,arg={})=>db.all(sql,params(arg)),
}}
function send(api,id,locale,key){return api.sendMessage({chat_id:Number(id),text:text(locale,key),reply_markup:{inline_keyboard:[[{text:text(locale,'open'),web_app:{url:APP_URL}}]]}})}
export function privateSender(message){
 if(message?.chat?.type!=='private'||!message?.from||message.from.id!==message.chat.id)return null;
 const id=String(message.from.id);
 return validId(id)?id:null;
}
const validKey=key=>typeof key==='string' && /^[A-Za-z0-9_-]{32,128}$/.test(key);
export async function callBridge(fetcher,key,body){
 if(!validKey(key))throw Error('Bridge unavailable');
 const r=await fetcher(BRIDGE_URL,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!r.ok)throw Error('Bridge unavailable');
 return await r.json();
}
export function createHandler({db,kv,fetch,api,now=Date.now}){
 const s=store(db);
 return async function(message){
  const id=privateSender(message);if(!id)return;
  const locale=lang(message.from.language_code);
  const command=String(message.text||'').trim().split(/\s+/)[0].split('@')[0].toLowerCase();
  if(command==='/start'||command==='/help')return send(api,id,locale,'start');
  if(command==='/reminders_off'){
   await s.run('DELETE FROM ap_reminder_subscriptions WHERE tg_id=:id',{id});
   return send(api,id,locale,'off');
  }
  if(command!=='/reminders_on')return;
  // Reserve this explicit choice before awaiting the bridge. A later /reminders_off
  // removes the pending row, so an in-flight opt-in cannot undo an opt-out.
  const time=now();
  const existing=await s.get('SELECT enabled FROM ap_reminder_subscriptions WHERE tg_id=:id',{id});
  if(existing?.enabled===1)return send(api,id,locale,'on');
  await s.run('INSERT INTO ap_reminder_subscriptions(tg_id,opted_at,next_check,enabled) VALUES(:id,:time,:time,0) ON CONFLICT(tg_id) DO UPDATE SET opted_at=:time,next_check=:time WHERE enabled=0',{id,time});
  try{
   const key=await kv.get(KEY,{consistent:true});
   const result=await callBridge(fetch,key,{action:'check',telegramId:id});
   if(result?.linked!==true){
    const removed=await s.run('DELETE FROM ap_reminder_subscriptions WHERE tg_id=:id AND opted_at=:time AND enabled=0',{id,time});
    if(removed.rowsAffected===1)return send(api,id,locale,'link');
    return;
   }
   const enabled=await s.run('UPDATE ap_reminder_subscriptions SET enabled=1 WHERE tg_id=:id AND opted_at=:time AND enabled=0',{id,time});
   if(enabled.rowsAffected===1)return send(api,id,locale,'on');
  }catch{
   const removed=await s.run('DELETE FROM ap_reminder_subscriptions WHERE tg_id=:id AND opted_at=:time AND enabled=0',{id,time});
   if(removed.rowsAffected===1)return send(api,id,locale,'error');
  }
 };
}
export function createSweep({db,kv,fetch,api,now=Date.now}){
 const s=store(db);
 return async function(){
  const key=await kv.get(KEY,{consistent:true});
  if(!validKey(key))return {configured:false,processed:0};
  const time=now();
  await s.run('DELETE FROM ap_reminder_deliveries WHERE reserved_at<:cutoff',{cutoff:time-WEEK});
  const due=await s.all('SELECT tg_id,opted_at FROM ap_reminder_subscriptions WHERE enabled=1 AND next_check<=:time ORDER BY next_check,tg_id LIMIT '+MAX_POLL,{time});
  const selected=[];
  for(const row of due){
   if(!validId(row.tg_id))continue;
   const lock=await s.run('UPDATE ap_reminder_subscriptions SET next_check=:next WHERE tg_id=:id AND opted_at=:opted AND enabled=1 AND next_check<=:time',{id:row.tg_id,opted:row.opted_at,time,next:time+FIVE_MINUTES});
   if(lock.rowsAffected===1) selected.push({telegramId:row.tg_id,optedAt:row.opted_at});
  }
  if(!selected.length)return {configured:true,processed:0};
  let response;
  try{response=await callBridge(fetch,key,{action:'poll',subscriptions:selected})}catch{return {configured:true,processed:0,unavailable:true}}
  if(!Array.isArray(response?.subscriptions))return {configured:true,processed:0};
  let processed=0;
  for(const wanted of selected){
   const matches=response.subscriptions.filter(x=>x?.telegramId===wanted.telegramId);
   if(matches.length!==1)continue;
   const result=matches[0],id=wanted.telegramId,opted=wanted.optedAt;
   if(result.linked===false){await s.run('DELETE FROM ap_reminder_subscriptions WHERE tg_id=:id AND opted_at=:opted',{id,opted});continue;}
   if(result.linked!==true||!Array.isArray(result.reminders))continue;
   let reserved=0;
   for(const notification of [...new Set(result.reminders)].slice(0,20)){
    if(typeof notification!=='string'||!uuid.test(notification))continue;
    // Reserve delivery atomically before Telegram send. Ambiguous failures are never retried, to avoid duplicate messages.
    const reservation=await s.run('INSERT OR IGNORE INTO ap_reminder_deliveries(tg_id,notification_id,reserved_at) SELECT :id,:notification,:time WHERE EXISTS(SELECT 1 FROM ap_reminder_subscriptions WHERE tg_id=:id AND opted_at=:opted AND enabled=1)',{id,notification,time,opted});
    reserved+=reservation.rowsAffected;
   }
   if(!reserved)continue;
   const stillEnabled=await s.get('SELECT tg_id FROM ap_reminder_subscriptions WHERE tg_id=:id AND opted_at=:opted AND enabled=1',{id,opted});
   if(!stillEnabled)continue;
   try{await send(api,id,result.locale,'due');processed++;}catch{/* at-most-once, no retry after ambiguous send */}
  }
  return {configured:true,processed};
 };
}
export async function configureBridge(kv,input){
 // Operator-only task, never an endpoint/handler. Do not print or return secrets.
 if(!validKey(input?.key)||input?.confirm!=='configure-autopulse-bridge')return {configured:false};
 await kv.set(KEY,input.key);
 return {configured:true};
}
