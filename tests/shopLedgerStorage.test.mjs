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


test('cashbook entries are saved and restored with the shop ledger', () => {
  const storage = new MemoryStorage();
  const ledger = { ...emptyShopLedger(), cashEntries: [{id:'cash1',amount:12500,direction:'in',date:'2027-01-02',source:'opening cash',sourceId:'manual1'}] };
  saveShopLedger(storage, ledger);
  assert.deepEqual(loadShopLedger(storage).cashEntries, ledger.cashEntries);
});

test('older shop ledgers migrate with an empty cashbook', () => {
  const storage = new MemoryStorage();
  const older = { ...emptyShopLedger() }; delete older.cashEntries;
  storage.setItem(SHOP_LEDGER_STORAGE_KEY, JSON.stringify(older));
  assert.deepEqual(loadShopLedger(storage).cashEntries, []);
});


test('legacy shop products get category and unit master records without changing their IDs', () => {
  const storage = new MemoryStorage();
  const legacy = { schemaVersion:1, products:[{id:'x',name:'Rice',categoryId:'চাল',unitId:'কেজি',active:true}], purchases:[],purchaseReturns:[],sales:[],saleReturns:[],adjustments:[],payments:[],expenses:[] };
  storage.setItem(SHOP_LEDGER_STORAGE_KEY, JSON.stringify(legacy));
  const loaded = loadShopLedger(storage);
  assert.deepEqual(loaded.categories, [{id:'চাল',name:'চাল',active:true}]);
  assert.deepEqual(loaded.units, [{id:'কেজি',name:'কেজি',active:true}]);
  assert.equal(loaded.products[0].categoryId, 'চাল');
  assert.equal(loaded.products[0].unitId, 'কেজি');
});

test('empty shop ledger starts with one active default category and unit', () => {
  const ledger = emptyShopLedger();
  assert.equal(ledger.categories.some(x=>x.active), true);
  assert.equal(ledger.units.some(x=>x.active), true);
});

test('legacy customer and supplier names migrate to separate typed master IDs', () => {
  const storage = new MemoryStorage();
  const legacy = { schemaVersion:1, products:[], categories:[], units:[], purchases:[{id:'p',supplierId:'Rahim',date:'2027-01-01',lines:[{productId:'x',quantity:1,unitCost:100}]}],purchaseReturns:[],sales:[{id:'s',customerId:'Rahim',date:'2027-01-01',lines:[{productId:'x',quantity:1,unitPrice:200,unitCostAtSale:100}]}],saleReturns:[],adjustments:[],payments:[],expenses:[] };
  legacy.products=[{id:'x',name:'Rice',categoryId:'c',unitId:'kg',active:true}];
  storage.setItem(SHOP_LEDGER_STORAGE_KEY, JSON.stringify(legacy));
  const loaded=loadShopLedger(storage);
  assert.equal(loaded.parties.length,2);
  assert.notEqual(loaded.sales[0].customerId,loaded.purchases[0].supplierId);
  assert.equal(loaded.parties.find(p=>p.id===loaded.sales[0].customerId).type,'customer');
  assert.equal(loaded.parties.find(p=>p.id===loaded.purchases[0].supplierId).type,'supplier');
});
