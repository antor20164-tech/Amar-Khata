import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLOUD_SYNC_KEYS, readLocalCloudPayload, validateCloudPayload, payloadHasData, cloudPayloadFingerprint } from '../cloud/cloudSync.ts';

class Store {
  values = new Map();
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
}

test('cloud snapshot includes legacy ledger and shop ledger but never device PIN', () => {
  const storage = new Store();
  storage.values.set('khata_customers', '[{"id":"c1","name":"Rahim","phone":"","openingBalance":0}]');
  storage.values.set('khata_pin', '1234');
  storage.values.set('amar_khata_shop_ledger_v1', JSON.stringify({schemaVersion:1,products:[],categories:[{id:'cat-general',name:'সাধারণ',active:true}],units:[{id:'unit-piece',name:'পিস',active:true}],parties:[],purchases:[],purchaseReturns:[],sales:[],saleReturns:[],adjustments:[],payments:[],expenses:[],cashEntries:[]}));
  const payload = readLocalCloudPayload(storage);
  assert.equal(payload.records.khata_customers, '[{"id":"c1","name":"Rahim","phone":"","openingBalance":0}]');
  assert.equal(payload.records.amar_khata_shop_ledger_v1, JSON.stringify({schemaVersion:1,products:[],categories:[{id:'cat-general',name:'সাধারণ',active:true}],units:[{id:'unit-piece',name:'পিস',active:true}],parties:[],purchases:[],purchaseReturns:[],sales:[],saleReturns:[],adjustments:[],payments:[],expenses:[],cashEntries:[]}));
  assert.equal('khata_pin' in payload.records, false);
  assert.equal(CLOUD_SYNC_KEYS.includes('khata_pin'), false);
});

test('cloud payload rejects malformed shapes, unsupported values and oversized records', () => {
  assert.throws(() => validateCloudPayload(null), /INVALID_CLOUD_PAYLOAD/);
  assert.throws(() => validateCloudPayload({schemaVersion:2,records:{}}), /INVALID_CLOUD_PAYLOAD/);
  assert.throws(() => validateCloudPayload({schemaVersion:1,records:{khata_customers:42}}), /INVALID_CLOUD_RECORD/);
  assert.throws(() => validateCloudPayload({schemaVersion:1,records:{khata_customers:'x'.repeat(4_000_001)}}), /CLOUD_RECORD_TOO_LARGE/);
});

test('cloud payload accepts known ledger keys and normalizes absent keys', () => {
  const payload = validateCloudPayload({schemaVersion:1,records:{khata_customers:'[]'}});
  assert.equal(payload.records.khata_customers, '[]');
  assert.equal(payload.records.amar_khata_shop_ledger_v1, null);
  assert.equal(payloadHasData(payload), false);
  assert.equal(payloadHasData(validateCloudPayload({schemaVersion:1,records:{khata_customers:'[{"id":"c1","name":"Rahim","phone":"","openingBalance":0}]'}})), true);
});

test('cloud fingerprint ignores JSON object key ordering', () => {
  const a = {schemaVersion:1,records:{khata_customers:'[]',khata_transactions:'[]'}};
  const b = {records:{khata_transactions:'[]',khata_customers:'[]'},schemaVersion:1};
  assert.equal(cloudPayloadFingerprint(a), cloudPayloadFingerprint(b));
});

test('default empty shop ledger and version metadata are not treated as user data', () => {
  const emptyLedger = JSON.stringify({schemaVersion:1,products:[],parties:[],purchases:[],purchaseReturns:[],sales:[],saleReturns:[],adjustments:[],payments:[],expenses:[],cashEntries:[],categories:[{id:'cat-general',name:'সাধারণ',active:true}],units:[{id:'unit-piece',name:'পিস',active:true}]});
  const payload = validateCloudPayload({schemaVersion:1,records:{khata_db_version:'1.2.0',khata_customers:'[]',khata_transactions:'[]',khata_profile:'{}',amar_khata_shop_ledger_v1:emptyLedger}});
  assert.equal(payloadHasData(payload), false);
});

test('database migration forces per-user RLS and routes all writes through atomic RPC', () => {
  const sql = readFileSync(new URL('../supabase/migrations/202701020001_secure_cloud_sync.sql', import.meta.url), 'utf8');
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /force row level security/i);
  assert.match(sql, /auth\.uid\(\) = user_id/i);
  assert.match(sql, /for update/i);
  assert.match(sql, /grant select on public\.user_cloud_state to authenticated/i);
  assert.doesNotMatch(sql, /grant select,\s*insert,\s*update on public\.user_cloud_state/i);
  assert.match(sql, /grant execute on function public\.save_my_cloud_state/i);
});

test('local snapshots with malformed JSON or unknown keys are blocked before upload', () => {
  const storage = new Store();
  storage.values.set('khata_customers', '{broken');
  assert.throws(() => readLocalCloudPayload(storage), /INVALID_CLOUD_JSON_RECORD/);
  assert.throws(() => validateCloudPayload({schemaVersion:1,records:{unexpected_secret:'x'}}), /UNKNOWN_CLOUD_RECORD/);
  assert.throws(() => validateCloudPayload({schemaVersion:1,records:{khata_customers:'{}'}}), /INVALID_CLOUD_LEDGER_ARRAY/);
});
