import type { CloudSnapshot } from './supabaseClient';
export const CLOUD_SYNC_KEYS=['khata_customers','khata_transactions','khata_pin','khata_profile','khata_db_version','amar_khata_shop_ledger_v1'] as const;
export type CloudPayload={schemaVersion:1;records:Partial<Record<(typeof CLOUD_SYNC_KEYS)[number],string|null>>};
export function readLocalCloudPayload(storage:Pick<Storage,'getItem'>):CloudPayload{
 const records:CloudPayload['records']={}; for(const key of CLOUD_SYNC_KEYS)records[key]=storage.getItem(key); return {schemaVersion:1,records};
}
export function validateCloudPayload(value:unknown):CloudPayload{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('INVALID_CLOUD_PAYLOAD');
 const c=value as Partial<CloudPayload>; if(c.schemaVersion!==1||!c.records||typeof c.records!=='object'||Array.isArray(c.records))throw new Error('INVALID_CLOUD_PAYLOAD');
 const records:CloudPayload['records']={}; for(const key of CLOUD_SYNC_KEYS){const v=c.records[key];if(v!==undefined&&v!==null&&typeof v!=='string')throw new Error('INVALID_CLOUD_RECORD');if(typeof v==='string'&&v.length>4_000_000)throw new Error('CLOUD_RECORD_TOO_LARGE');records[key]=v??null;} return {schemaVersion:1,records};
}
export function payloadHasData(p:CloudPayload):boolean{return Object.values(p.records).some(v=>v!==null&&v!==undefined&&v!=='[]'&&v!=='{}');}
export function snapshotIsSame(a:CloudSnapshot|null,b:CloudSnapshot|null):boolean{return a?.revision===b?.revision;}
