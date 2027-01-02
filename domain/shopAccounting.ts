/**
 * Pure accounting domain functions for Amar Khata.
 * All monetary values are stored in the smallest currency unit (poisha) as integers.
 * These functions do not mutate input records and never rewrite the legacy customer ledger.
 */

export type Id = string;

export interface Product {
  id: Id;
  name: string;
  categoryId: Id;
  unitId: Id;
  active: boolean;
}

export interface PurchaseLine { productId: Id; quantity: number; unitCost: number }
export interface SaleLine { productId: Id; quantity: number; unitPrice: number; unitCostAtSale: number }
export interface StockAdjustment { id: Id; productId: Id; quantityDelta: number; reason: string; date: string }
export interface Purchase { id: Id; supplierId: Id; date: string; lines: PurchaseLine[]; }
export interface PurchaseReturn { id: Id; purchaseId: Id; supplierId: Id; date: string; lines: PurchaseLine[] }
export interface Sale { id: Id; customerId: Id; date: string; lines: SaleLine[] }
export interface SaleReturn { id: Id; saleId: Id; customerId: Id; date: string; lines: Array<{ productId: Id; quantity: number; refundUnitPrice: number; returnedUnitCost: number }> }
export interface Payment { id: Id; partyId: Id; amount: number; date: string; direction: 'in' | 'out'; method: 'cash' | 'bank' | 'other'; sourceType: 'sale' | 'purchase' | 'customer' | 'supplier'; sourceId: Id }
export interface Expense { id: Id; amount: number; date: string; category: string; description: string }
export interface CashEntry { id: Id; amount: number; direction: 'in' | 'out'; date: string; source: string; sourceId: Id }

const finitePositive = (n: number) => Number.isFinite(n) && n > 0;
const validMoney = (n: number) => Number.isSafeInteger(n) && n > 0;
const assertReturnCaps = <T extends {id:string; lines:Array<{productId:string;quantity:number}>}, R extends {lines:Array<{productId:string;quantity:number}>}>(sources:T[], returns:R[], getSourceId:(ret:R)=>string, label:string) => {
  const sourceById = new Map(sources.map(source => [source.id, source]));
  const returned = new Map<string, number>();
  for (const ret of returns) {
    const sourceId = getSourceId(ret);
    const source = sourceById.get(sourceId);
    if (!source) throw new Error(label + ': missing source');
    for (const line of ret.lines) {
      const original = source.lines.filter(x => x.productId === line.productId).reduce((n, x) => n + x.quantity, 0);
      const key = sourceId + ':' + line.productId;
      const total = (returned.get(key) ?? 0) + line.quantity;
      if (original <= 0 || total > original) throw new Error(label + ': return quantity exceeds source invoice');
      returned.set(key, total);
    }
  }
};
const validDate = (s: string) => typeof s === 'string' && Number.isFinite(Date.parse(s));
const assertUniqueIds = (items: Array<{id: string}>, label: string) => {
  const seen = new Set<string>();
  for (const item of items) {
    if (!item.id || seen.has(item.id)) throw new Error(label + ': duplicate or empty id');
    seen.add(item.id);
  }
};
const assertLines = (lines: Array<{productId: string; quantity: number; unitCost?: number; unitPrice?: number}>, label: string) => {
  if (!Array.isArray(lines) || lines.length === 0) throw new Error(label + ': at least one line is required');
  for (const line of lines) {
    if (!line.productId || !finitePositive(line.quantity)) throw new Error(label + ': invalid product or quantity');
    const price = line.unitCost ?? line.unitPrice;
    if (!finitePositive(price ?? NaN)) throw new Error(label + ': invalid unit price');
  }
};

/** Validates a complete new shop ledger before it is accepted for persistence. */
export function validateShopLedger(data: {
  products: Product[]; purchases: Purchase[]; purchaseReturns: PurchaseReturn[];
  sales: Sale[]; saleReturns: SaleReturn[]; adjustments: StockAdjustment[];
  payments: Payment[]; expenses: Expense[];
}): void {
  const products = new Set(data.products.map(p => p.id));
  assertUniqueIds(data.products, 'products');
  for (const p of data.products) if (!p.name.trim() || !p.categoryId || !p.unitId) throw new Error('products: invalid product');
  const purchaseIds = new Set(data.purchases.map(x => x.id));
  const saleIds = new Set(data.sales.map(x => x.id));
  for (const [items, label] of [[data.purchases, 'purchases'], [data.purchaseReturns, 'purchase returns'], [data.sales, 'sales'], [data.saleReturns, 'sales returns'], [data.adjustments, 'adjustments'], [data.payments, 'payments'], [data.expenses, 'expenses']] as const) assertUniqueIds(items, label);
  for (const p of data.purchases) {
    if (!validDate(p.date) || !p.supplierId) throw new Error('purchases: invalid header');
    assertLines(p.lines, 'purchases');
  }
  for (const r of data.purchaseReturns) {
    if (!purchaseIds.has(r.purchaseId) || !validDate(r.date) || !r.supplierId) throw new Error('purchase returns: missing source');
    assertLines(r.lines, 'purchase returns');
  }
  for (const s of data.sales) {
    if (!validDate(s.date) || !s.customerId) throw new Error('sales: invalid header');
    if (!Array.isArray(s.lines) || !s.lines.length) throw new Error('sales: empty lines');
    for (const l of s.lines) if (!l.productId || !finitePositive(l.quantity) || !validMoney(l.unitPrice) || !validMoney(l.unitCostAtSale)) throw new Error('sales: invalid line');
  }
  for (const r of data.saleReturns) {
    if (!saleIds.has(r.saleId) || !validDate(r.date) || !r.customerId || !r.lines.length) throw new Error('sales returns: missing source');
    for (const l of r.lines) if (!l.productId || !finitePositive(l.quantity) || !finitePositive(l.refundUnitPrice) || !finitePositive(l.returnedUnitCost)) throw new Error('sales returns: invalid line');
  }
  for (const r of data.purchaseReturns) if (r.lines.some(l => !validMoney(l.unitCost))) throw new Error('purchase returns: invalid money value');\n  for (const a of data.adjustments) if (!products.has(a.productId) || !Number.isFinite(a.quantityDelta) || a.quantityDelta === 0 || !validDate(a.date) || !a.reason.trim()) throw new Error('adjustments: invalid record');
  for (const p of data.payments) {\n    if (!p.partyId || !validMoney(p.amount) || !validDate(p.date) || !p.sourceId) throw new Error('payments: invalid record');\n    if (p.sourceType === 'sale' && (p.direction !== 'in' || !saleIds.has(p.sourceId))) throw new Error('payments: invalid sale allocation');\n    if (p.sourceType === 'purchase' && (p.direction !== 'out' || !purchaseIds.has(p.sourceId))) throw new Error('payments: invalid purchase allocation');\n  }
  for (const e of data.expenses) if (!validMoney(e.amount) || !validDate(e.date) || !e.category.trim()) throw new Error('expenses: invalid record');
  for (const list of [data.purchases, data.purchaseReturns, data.sales, data.saleReturns]) {
    for (const doc of list) for (const line of doc.lines) if (!products.has(line.productId)) throw new Error('document references unknown product');
  }
}

/** On-hand quantity from posted immutable movements. */
export function calculateStock(productId: Id, data: {
  purchases: Purchase[]; purchaseReturns: PurchaseReturn[]; sales: Sale[];
  saleReturns: SaleReturn[]; adjustments: StockAdjustment[];
}): number {
  const sum = (rows: Array<{lines: Array<{productId: string; quantity: number}>}>) =>
    rows.reduce((total, row) => total + row.lines.filter(l => l.productId === productId).reduce((n, l) => n + l.quantity, 0), 0);
  const bought = sum(data.purchases);
  const returnedToSupplier = sum(data.purchaseReturns);
  const sold = sum(data.sales);
  const returnedByCustomer = sum(data.saleReturns);
  const adjusted = data.adjustments.filter(a => a.productId === productId).reduce((n, a) => n + a.quantityDelta, 0);
  return bought - returnedToSupplier - sold + returnedByCustomer + adjusted;
}

export function calculateSaleTotal(sale: Sale): number {
  return sale.lines.reduce((n, l) => n + l.quantity * l.unitPrice, 0);
}
export function calculatePurchaseTotal(purchase: Purchase): number {
  return purchase.lines.reduce((n, l) => n + l.quantity * l.unitCost, 0);
}
export function calculateSaleReturnTotal(ret: SaleReturn): number {
  return ret.lines.reduce((n, l) => n + l.quantity * l.refundUnitPrice, 0);
}
export function calculatePurchaseReturnTotal(ret: PurchaseReturn): number {
  return ret.lines.reduce((n, l) => n + l.quantity * l.unitCost, 0);
}

/** Net receivable/payable; payments must be allocated to the same party and source externally. */
export function calculateCustomerBalance(customerId: Id, sales: Sale[], returns: SaleReturn[], payments: Payment[]): number {
  const sold = sales.filter(s => s.customerId === customerId).reduce((n, s) => n + calculateSaleTotal(s), 0);
  const refunded = returns.filter(r => r.customerId === customerId).reduce((n, r) => n + calculateSaleReturnTotal(r), 0);
  const paid = payments.filter(p => p.partyId === customerId && p.direction === 'in').reduce((n, p) => n + p.amount, 0);
  return sold - refunded - paid;
}
export function calculateSupplierBalance(supplierId: Id, purchases: Purchase[], returns: PurchaseReturn[], payments: Payment[]): number {
  const bought = purchases.filter(p => p.supplierId === supplierId).reduce((n, p) => n + calculatePurchaseTotal(p), 0);
  const returned = returns.filter(r => r.supplierId === supplierId).reduce((n, r) => n + calculatePurchaseReturnTotal(r), 0);
  const paid = payments.filter(p => p.partyId === supplierId && p.direction === 'out').reduce((n, p) => n + p.amount, 0);
  return bought - returned - paid;
}

/** Cashbook is derived only from actual cash/bank movements, never from invoice totals. */
export function calculateCashbook(entries: CashEntry[]): { moneyIn: number; moneyOut: number; balance: number } {
  assertUniqueIds(entries, 'cashbook');
  const moneyIn = entries.filter(e => e.direction === 'in').reduce((n, e) => n + e.amount, 0);
  const moneyOut = entries.filter(e => e.direction === 'out').reduce((n, e) => n + e.amount, 0);
  if (entries.some(e => !validMoney(e.amount) || !validDate(e.date) || !['in','out'].includes(e.direction) || !e.sourceId || !e.source)) throw new Error('cashbook: invalid entry');
  return { moneyIn, moneyOut, balance: moneyIn - moneyOut };
}

/** Net sales and COGS reverse returned goods at their recorded return valuation. */
export function calculateProfitLoss(sales: Sale[], returns: SaleReturn[], expenses: Expense[]) {
  const grossSales = sales.reduce((n, s) => n + calculateSaleTotal(s), 0);
  const salesReturns = returns.reduce((n, r) => n + calculateSaleReturnTotal(r), 0);
  const costOfGoodsSold = sales.reduce((n, s) => n + s.lines.reduce((m, l) => m + l.quantity * l.unitCostAtSale, 0), 0);
  const returnedCost = returns.reduce((n, r) => n + r.lines.reduce((m, l) => m + l.quantity * l.returnedUnitCost, 0), 0);
  const totalExpenses = expenses.reduce((n, e) => n + e.amount, 0);
  const netSales = grossSales - salesReturns;
  const netCostOfGoodsSold = costOfGoodsSold - returnedCost;
  return { grossSales, salesReturns, netSales, costOfGoodsSold, returnedCost, netCostOfGoodsSold, totalExpenses, netProfit: netSales - netCostOfGoodsSold - totalExpenses };
}
