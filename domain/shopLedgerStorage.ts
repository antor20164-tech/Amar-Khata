import { validateShopLedger, type Product, type Purchase, type PurchaseReturn, type Sale, type SaleReturn, type StockAdjustment, type Payment, type Expense, type CashEntry, type Category, type Unit, type Party } from './shopAccounting.ts';

export interface ShopLedger {
  schemaVersion: 1;
  products: Product[];
  categories: Category[];
  units: Unit[];
  parties: Party[];
  purchases: Purchase[];
  purchaseReturns: PurchaseReturn[];
  sales: Sale[];
  saleReturns: SaleReturn[];
  adjustments: StockAdjustment[];
  payments: Payment[];
  expenses: Expense[];
  cashEntries: CashEntry[];
}
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
export const SHOP_LEDGER_STORAGE_KEY = 'amar_khata_shop_ledger_v1';

export function emptyShopLedger(): ShopLedger {
  return { schemaVersion: 1, products: [], categories: [{id:'cat-general',name:'সাধারণ',active:true}], units: [{id:'unit-piece',name:'পিস',active:true}], parties: [], purchases: [], purchaseReturns: [], sales: [], saleReturns: [], adjustments: [], payments: [], expenses: [], cashEntries: [] };
}
function validate(ledger: ShopLedger): void {
  if (!ledger || ledger.schemaVersion !== 1) throw new Error('Unsupported shop ledger version');
  if (!Array.isArray(ledger.cashEntries)) ledger.cashEntries = [];
  if (!Array.isArray(ledger.parties)) ledger.parties = [];
  // Migrate legacy free-text party references into type-safe stable master IDs.
  const partyIdMap = new Map<string,string>();
  const ensureParty = (legacyId: string, type: 'customer'|'supplier') => {
    if (!legacyId) return legacyId;
    const key = type + ':' + legacyId;
    if (partyIdMap.has(key)) return partyIdMap.get(key)!;
    const existing = ledger.parties.find(p => p.id === legacyId && p.type === type);
    if (existing) { partyIdMap.set(key, existing.id); return existing.id; }
    const id = 'legacy-' + type + ':' + encodeURIComponent(legacyId);
    if (!ledger.parties.some(p => p.id === id)) ledger.parties.push({id,type,name:legacyId,phone:'',address:'',openingBalance:0,active:true});
    partyIdMap.set(key,id);
    return id;
  };
  for (const doc of ledger.sales ?? []) doc.customerId = ensureParty(doc.customerId,'customer');
  for (const doc of ledger.saleReturns ?? []) doc.customerId = ensureParty(doc.customerId,'customer');
  for (const doc of ledger.purchases ?? []) doc.supplierId = ensureParty(doc.supplierId,'supplier');
  for (const doc of ledger.purchaseReturns ?? []) doc.supplierId = ensureParty(doc.supplierId,'supplier');
  for (const payment of ledger.payments ?? []) {
    const type = payment.sourceType === 'customer' || payment.sourceType === 'sale' ? 'customer' : 'supplier';
    payment.partyId = ensureParty(payment.partyId,type);
  }
  // Backfill master records for existing products without changing their IDs.
  if (!Array.isArray(ledger.categories)) ledger.categories = [];
  if (!Array.isArray(ledger.units)) ledger.units = [];
  for (const p of ledger.products ?? []) {
    if (!ledger.categories.some(c => c.id === p.categoryId)) ledger.categories.push({id:p.categoryId,name:p.categoryId,active:true});
    if (!ledger.units.some(u => u.id === p.unitId)) ledger.units.push({id:p.unitId,name:p.unitId,active:true});
  }
  if (ledger.categories.length === 0) ledger.categories.push({id:'cat-general',name:'সাধারণ',active:true});
  if (ledger.units.length === 0) ledger.units.push({id:'unit-piece',name:'পিস',active:true});
  validateShopLedger(ledger);
}

/** Reads the separate shop ledger key. Legacy khata_* keys are never changed. */
export function loadShopLedger(storage: StorageLike): ShopLedger {
  const raw = storage.getItem(SHOP_LEDGER_STORAGE_KEY);
  if (raw === null) return emptyShopLedger();
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error('Shop ledger data is unreadable; original storage was left untouched'); }
  validate(parsed as ShopLedger);
  const migrated = parsed as ShopLedger;
  return migrated;
}

/** Validates before writing and restores the previous value if the write fails. */
export function saveShopLedger(storage: StorageLike, ledger: ShopLedger): void {
  validate(ledger);
  const previous = storage.getItem(SHOP_LEDGER_STORAGE_KEY);
  try {
    storage.setItem(SHOP_LEDGER_STORAGE_KEY, JSON.stringify(ledger));
  } catch (error) {
    try {
      if (previous === null) {
        storage.removeItem(SHOP_LEDGER_STORAGE_KEY);
      } else {
        storage.setItem(SHOP_LEDGER_STORAGE_KEY, previous);
      }
    } catch { /* preserve the original write error */ }
    throw error;
  }
}
