import type { CloudSnapshot } from './supabaseClient';
import { validateShopLedger } from '../domain/shopAccounting.ts';
export const CLOUD_SYNC_KEYS=['khata_customers','khata_transactions','khata_profile','khata_db_version','amar_khata_shop_ledger_v1'] as const;
export type CloudPayload={schemaVersion:1;records:Partial<Record<(typeof CLOUD_SYNC_KEYS)[number],string|null>>};
export function readLocalCloudPayload(storage:Pick<Storage,'getItem'>):CloudPayload{
 const records:CloudPayload['records']={}; for(const key of CLOUD_SYNC_KEYS)records[key]=storage.getItem(key); return validateCloudPayload({schemaVersion:1,records});
}
export function validateCloudPayload(value:unknown):CloudPayload{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('INVALID_CLOUD_PAYLOAD');
 const c=value as Partial<CloudPayload>; if(c.schemaVersion!==1||!c.records||typeof c.records!=='object'||Array.isArray(c.records))throw new Error('INVALID_CLOUD_PAYLOAD');
 if(Object.keys(candidate.records).some(key=>!CLOUD_SYNC_KEYS.includes(key as any)))throw new Error('UNKNOWN_CLOUD_RECORD');
 const records:CloudPayload['records']={}; for(const key of CLOUD_SYNC_KEYS){const v=c.records[key];if(v!==undefined&&v!==null&&typeof v!=='string')throw new Error('INVALID_CLOUD_RECORD');if(typeof v==='string'&&v.length>4_000_000)throw new Error('CLOUD_RECORD_TOO_LARGE');
   if(typeof v==='string'&&key!=='khata_db_version'){
    let parsed:unknown;try{parsed=JSON.parse(v);}catch{throw new Error('INVALID_CLOUD_JSON_RECORD');}
    if((key==='khata_customers'||key==='khata_transactions')&&!Array.isArray(parsed))throw new Error('INVALID_CLOUD_LEDGER_ARRAY');
    if(key==='khata_customers'){
     const ids=new Set<string>();for(const row of parsed as any[]){if(!row||typeof row.id!=='string'||!row.id||ids.has(row.id)||typeof row.name!=='string'||typeof row.phone!=='string'||!Number.isFinite(Number(row.openingBalance))||Number(row.openingBalance)<0)throw new Error('INVALID_CLOUD_CUSTOMER');ids.add(row.id);}
    }
    if(key==='khata_transactions'){
     const customers=records.khata_customers?JSON.parse(records.khata_customers):[];const customerIds=new Set((customers as any[]).map(row=>row.id));const ids=new Set<string>();
     for(const row of parsed as any[]){if(!row||typeof row.id!=='string'||!row.id||ids.has(row.id)||!customerIds.has(row.customerId)||!['due','payment'].includes(row.type)||!Number.isFinite(Number(row.amount))||Number(row.amount)<=0||typeof row.date!=='string'||!Number.isFinite(Date.parse(row.date))||typeof row.description!=='string')throw new Error('INVALID_CLOUD_TRANSACTION');ids.add(row.id);}
    }
    if(key==='khata_profile'&&(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||!['shopName','ownerName','phone','address'].every(field=>(parsed as any)[field]===undefined||typeof (parsed as any)[field]==='string')))throw new Error('INVALID_CLOUD_PROFILE');
    if(key==='amar_khata_shop_ledger_v1'){
     if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||(parsed as any).schemaVersion!==1)throw new Error('INVALID_CLOUD_SHOP_LEDGER');
     const ledger=parsed as Record<string,unknown>;
     for(const field of ['products','purchases','purchaseReturns','sales','saleReturns','adjustments','payments','expenses'])if(!Array.isArray(ledger[field]))throw new Error('INVALID_CLOUD_SHOP_LEDGER');
     for(const field of ['parties','categories','units','cashEntries'])if(ledger[field]!==undefined&&!Array.isArray(ledger[field]))throw new Error('INVALID_CLOUD_SHOP_LEDGER');
     try{validateShopLedger(parsed as any);}catch{throw new Error('INVALID_CLOUD_SHOP_LEDGER');}
    }
   }
   records[key]=v??null;} return {schemaVersion:1,records};
}
export function payloadHasData(p:CloudPayload):boolean {
 for(const key of CLOUD_SYNC_KEYS){
  const raw=p.records[key]; if(!raw)continue;
  if(key==='khata_db_version')continue;
  try{
   const value=JSON.parse(raw);
   if(key==='khata_customers'||key==='khata_transactions'){if(Array.isArray(value)&&value.length>0)return true;continue;}
   if(key==='khata_profile'){if(value&&typeof value==='object'&&Object.values(value).some(v=>typeof v==='string'&&v.trim()!==''&&v!=='আমার খাতা'))return true;continue;}
   if(key==='amar_khata_shop_ledger_v1'){
    if(!value||typeof value!=='object')return true;
    if(['products','parties','purchases','purchaseReturns','sales','saleReturns','adjustments','payments','expenses','cashEntries'].some(k=>Array.isArray(value[k])&&value[k].length>0))return true;
    continue;
   }
  }catch{return true;}
 }
 return false;
}
export function cloudPayloadFingerprint(value:unknown):string {
 const p=validateCloudPayload(value);
 const records=Object.fromEntries([...CLOUD_SYNC_KEYS].sort().map(key=>[key,p.records[key]??null]));
 return JSON.stringify({schemaVersion:1,records});
}
export function snapshotIsSame(a:CloudSnapshot|null,b:CloudSnapshot|null):boolean{return a?.revision===b?.revision;}
