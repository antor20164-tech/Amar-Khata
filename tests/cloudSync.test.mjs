import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOUD_SYNC_KEYS, readLocalCloudPayload, validateCloudPayload, payloadHasData } from '../cloud/cloudSync.ts';

class Store {
  values = new Map();
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
}

test('cloud snapshot includes legacy ledger and shop ledger but never device PIN', () => {
  const storage = new Store();
  storage.values.set('khata_customers', '[{"id":"c1"}]');
  storage.values.set('khata_pin', '1234');
  storage.values.set('amar_khata_shop_ledger_v1', '{"schemaVersion":1}');
  const payload = readLocalCloudPayload(storage);
  assert.equal(payload.records.khata_customers, '[{"id":"c1"}]');
  assert.equal(payload.records.amar_khata_shop_ledger_v1, '{"schemaVersion":1}');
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
  assert.equal(payloadHasData(validateCloudPayload({schemaVersion:1,records:{khata_customers:'[1]'}})), true);
});
