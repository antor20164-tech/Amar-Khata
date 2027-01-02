import { validateShopLedger, type Product, type Purchase, type PurchaseReturn, type Sale, type SaleReturn, type StockAdjustment, type Payment, type Expense } from './shopAccounting';

export interface ShopLedger {
  schemaVersion: 1;
  products: Product[];
  purchases: Purchase[];
  purchaseReturns: PurchaseReturn[];
  sales: Sale[];
  saleReturns: SaleReturn[];
  adjustments: StockAdjustment[];
  payments: Payment[];
  expenses: Expense[];
}
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
export const SHOP_LEDGER_STORAGE_KEY = 'amar_khata_shop_ledger_v1';

export function emptyShopLedger(): ShopLedger {
  return { schemaVersion: 1, products: [], purchases: [], purchaseReturns: [], sales: [], saleReturns: [], adjustments: [], payments: [], expenses: [] };
}
function validate(ledger: ShopLedger): void {
  if (!ledger || ledger.schemaVersion !== 1) throw new Error('Unsupported shop ledger version');
  validateShopLedger(ledger);
}

/** Reads the separate shop ledger key. Legacy khata_* keys are never changed. */
export function loadShopLedger(storage: StorageLike): ShopLedger {
  const raw = storage.getItem(SHOP_LEDGER_STORAGE_KEY);
  if (raw === null) return emptyShopLedger();
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error('Shop ledger data is unreadable; original storage was left untouched'); }
  validate(parsed as ShopLedger);
  return parsed as ShopLedger;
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
        const removable = storage as StorageLike & { removeItem?: (key: string) => void };
        removable.removeItem?.(SHOP_LEDGER_STORAGE_KEY);
      } else {
        storage.setItem(SHOP_LEDGER_STORAGE_KEY, previous);
      }
    } catch { /* preserve the original write error */ }
    throw error;
  }
}
