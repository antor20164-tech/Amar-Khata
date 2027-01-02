import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyShopLedger } from '../domain/shopLedgerStorage.ts';
import { loadShopLedger, saveShopLedger, SHOP_LEDGER_STORAGE_KEY } from '../domain/shopLedgerStorage.ts';

class MemoryStorage {
  values = new Map();
  failNextWrite = false;
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) {
    if (this.failNextWrite) { this.failNextWrite = false; throw new Error('quota exceeded'); }
    this.values.set(key, value);
  }
  removeItem(key) { this.values.delete(key); }
}

test('new shop ledger is separate and does not touch legacy customer ledger keys', () => {
  const storage = new MemoryStorage();
  storage.setItem('khata_customers', '[{"id":"legacy"}]');
  const ledger = emptyShopLedger();
  saveShopLedger(storage, ledger);
  assert.deepEqual(loadShopLedger(storage), ledger);
  assert.equal(storage.getItem('khata_customers'), '[{"id":"legacy"}]');
});

test('corrupt shop ledger is rejected without overwriting the stored value', () => {
  const storage = new MemoryStorage();
  storage.setItem(SHOP_LEDGER_STORAGE_KEY, '{broken');
  assert.throws(() => loadShopLedger(storage), /unreadable/);
  assert.equal(storage.getItem(SHOP_LEDGER_STORAGE_KEY), '{broken');
});

test('invalid shop ledger is rejected before persistence', () => {
  const storage = new MemoryStorage();
  const ledger = { ...emptyShopLedger(), products: [{ id:'x', name:'', categoryId:'c', unitId:'kg', active:true }] };
  assert.throws(() => saveShopLedger(storage, ledger), /invalid product/);
  assert.equal(storage.getItem(SHOP_LEDGER_STORAGE_KEY), null);
});

test('failed write restores the previous shop ledger snapshot', () => {
  const storage = new MemoryStorage();
  const original = emptyShopLedger();
  saveShopLedger(storage, original);
  const before = storage.getItem(SHOP_LEDGER_STORAGE_KEY);
  storage.failNextWrite = true;
  assert.throws(() => saveShopLedger(storage, { ...original, products: [{id:'x',name:'Rice',categoryId:'c',unitId:'kg',active:true}] }), /quota exceeded/);
  assert.equal(storage.getItem(SHOP_LEDGER_STORAGE_KEY), before);
});
