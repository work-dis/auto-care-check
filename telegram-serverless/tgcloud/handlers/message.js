import { db, kv, fetch, api } from 'sdk';
import { createHandler } from '../lib/reminders.js';
export default createHandler({ db, kv, fetch, api });
