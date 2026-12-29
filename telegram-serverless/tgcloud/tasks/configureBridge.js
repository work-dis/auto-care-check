import { kv } from 'sdk';
import { configureBridge } from '../lib/reminders.js';
export default async function configureAutoPulseBridge(input) { return configureBridge(kv, input); }
