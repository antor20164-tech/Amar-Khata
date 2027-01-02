/**
 * Pure accounting domain functions for Amar Khata.
 * Money values are integer poisha. Functions never mutate the legacy ledger.
 */
export type Id = string;
export interface Category { id: Id; name: string; active: boolean }
export interface Unit { id: Id; name: string; active: boolean }
export interface Party { id: Id; type: 'customer' | 'supplier'; name: string; phone: string; address: string; openingBalance: number; active: boolean }
export interface Product { id: Id; name: string; categoryId: Id; unitId: Id; active: boolean }
export interface PurchaseLine { productId: Id; quantity: number; unitCost: number }
export interface SaleLine { productId: Id; quantity: number; unitPrice: number; unitCostAtSale: number }
export interface StockAdjustment { id: Id; productId: Id; quantityDelta: number; reason: string; date: string }
export interface Purchase { id: Id; supplierId: Id; date: string; lines: PurchaseLine[]; discount?: number }
export interface PurchaseReturn { id: Id; purchaseId: Id; supplierId: Id; date: string; lines: PurchaseLine[]; settlement?: 'cash' | 'due' }
export interface Sale { id: Id; customerId: Id; date: string; lines: SaleLine[]; discount?: number }
export interface SaleReturn { id: Id; saleId: Id; customerId: Id; date: string; lines: Array<{ productId: Id; quantity: number; refundUnitPrice: number; returnedUnitCost: number }>; settlement?: 'cash' | 'due' }
export interface Payment { id: Id; partyId: Id; amount: number; date: string; direction: 'in' | 'out'; method: 'cash' | 'bank' | 'other'; sourceType: 'sale' | 'purchase' | 'customer' | 'supplier'; sourceId: Id }
export interface Expense { id: Id; amount: number; date: string; category: string; description: string }
export interface CashEntry { id: Id; amount: number; direction: 'in' | 'out'; date: string; source: string; sourceId: Id }

const positive = (n: number): boolean => Number.isFinite(n) && n > 0;
const money = (n: number): boolean => Number.isSafeInteger(n) && n > 0;
const validDate = (s: string): boolean => typeof s === 'string' && Number.isFinite(Date.parse(s));
function unique(items: Array<{ id: string }>, label: string): void {
  const seen = new Set<string>();
  for (const item of items) {
    if (!item || typeof item.id !== 'string' || !item.id.trim() || seen.has(item.id)) throw new Error(label + ': duplicate or empty id');
    seen.add(item.id);
  }
}
function linesValid(lines: Array<{productId:string;quantity:number;unitCost?:number;unitPrice?:number}>, label:string): void {
  if (!Array.isArray(lines) || lines.length === 0) throw new Error(label + ': at least one line is required');
  for (const line of lines) {
    const price = line.unitCost ?? line.unitPrice;
    if (!line.productId || !positive(line.quantity) || !money(price ?? NaN)) throw new Error(label + ': invalid line');
  }
}
function assertReturnCaps<T extends {id:string;lines:Array<{productId:string;quantity:number}>}, R extends {lines:Array<{productId:string;quantity:number}>}>(
  sources:T[], returns:R[], sourceId:(r:R)=>string, label:string
): void {
  const byId = new Map(sources.map(s => [s.id, s]));
  const totals = new Map<string, number>();
  for (const ret of returns) {
    const source = byId.get(sourceId(ret));
    if (!source) throw new Error(label + ': missing source');
    for (const line of ret.lines) {
      const original = source.lines.filter(x => x.productId === line.productId).reduce((n,x)=>n+x.quantity,0);
      const key = source.id + ':' + line.productId;
      const returned = (totals.get(key) ?? 0) + line.quantity;
      if (original <= 0 || returned > original) throw new Error(label + ': return quantity exceeds source invoice');
      totals.set(key, returned);
    }
  }
}

/** Validate new shop-ledger data before it is persisted. */
export function validateShopLedger(data: {
  products: Product[]; categories?: Category[]; units?: Unit[]; parties?: Party[]; purchases: Purchase[]; purchaseReturns: PurchaseReturn[];
  sales: Sale[]; saleReturns: SaleReturn[]; adjustments: StockAdjustment[];
  payments: Payment[]; expenses: Expense[]; cashEntries?: CashEntry[];
}): void {
  for (const key of ['products','purchases','purchaseReturns','sales','saleReturns','adjustments','payments','expenses'] as const) {
    if (!Array.isArray(data[key])) throw new Error(key + ': expected array');
  }
  unique(data.products,'products');
  const categories = data.categories ?? [];
  const units = data.units ?? [];
  unique(categories,'categories');
  unique(units,'units');
  for (const c of categories) if (typeof c.name !== 'string' || !c.name.trim() || typeof c.active !== 'boolean') throw new Error('categories: invalid category');
  for (const u of units) if (typeof u.name !== 'string' || !u.name.trim() || typeof u.active !== 'boolean') throw new Error('units: invalid unit');
  const parties = data.parties ?? [];
  unique(parties,'parties');
  for (const p of parties) if (!['customer','supplier'].includes(p.type) || typeof p.name !== 'string' || !p.name.trim() || typeof p.phone !== 'string' || typeof p.address !== 'string' || !Number.isSafeInteger(p.openingBalance) || p.openingBalance < 0 || typeof p.active !== 'boolean') throw new Error('parties: invalid party');
  const categoryIds = new Set(categories.map(c => c.id));
  const unitIds = new Set(units.map(u => u.id));
  unique(data.purchases,'purchases');
  unique(data.purchaseReturns,'purchase returns');
  unique(data.sales,'sales');
  unique(data.saleReturns,'sales returns');
  unique(data.adjustments,'adjustments');
  unique(data.payments,'payments');
  unique(data.expenses,'expenses');

  if (parties.length) {
    const partyMap = new Map(parties.map(p => [p.id,p]));
    for (const sale of data.sales) if (partyMap.get(sale.customerId)?.type !== 'customer') throw new Error('sales: customer master record missing');
    for (const purchase of data.purchases) if (partyMap.get(purchase.supplierId)?.type !== 'supplier') throw new Error('purchases: supplier master record missing');
    for (const ret of data.saleReturns) if (partyMap.get(ret.customerId)?.type !== 'customer') throw new Error('sales returns: customer master record missing');
    for (const ret of data.purchaseReturns) if (partyMap.get(ret.supplierId)?.type !== 'supplier') throw new Error('purchase returns: supplier master record missing');
    for (const payment of data.payments) {
      const expected = payment.sourceType === 'sale' || payment.sourceType === 'customer' ? 'customer' : 'supplier';
      if (partyMap.get(payment.partyId)?.type !== expected) throw new Error('payments: party master record missing');
    }
  }
  const productIds = new Set(data.products.map(p => p.id));
  for (const p of data.products) {
    if (typeof p.name !== 'string' || !p.name.trim() || !p.categoryId || !p.unitId || typeof p.active !== 'boolean' || (categories.length > 0 && !categoryIds.has(p.categoryId)) || (units.length > 0 && !unitIds.has(p.unitId))) throw new Error('products: invalid product');
  }
  for (const p of data.purchases) {
    if (!p.supplierId || !validDate(p.date)) throw new Error('purchases: invalid header');
    linesValid(p.lines,'purchases');
    if (p.discount !== undefined && (!Number.isSafeInteger(p.discount) || p.discount < 0 || p.discount > p.lines.reduce((n,l)=>n+l.quantity*l.unitCost,0))) throw new Error('purchases: invalid discount');
  }
  for (const s of data.sales) {
    if (!s.customerId || !validDate(s.date) || !Array.isArray(s.lines) || !s.lines.length) throw new Error('sales: invalid header');
    for (const l of s.lines) if (!l.productId || !positive(l.quantity) || !money(l.unitPrice) || !money(l.unitCostAtSale)) throw new Error('sales: invalid line');
    if (s.discount !== undefined && (!Number.isSafeInteger(s.discount) || s.discount < 0 || s.discount > s.lines.reduce((n,l)=>n+l.quantity*l.unitPrice,0))) throw new Error('sales: invalid discount');
  }
  for (const r of data.purchaseReturns) {
    if (r.settlement !== undefined && !['cash','due'].includes(r.settlement)) throw new Error('purchase returns: invalid settlement');
    if (!r.supplierId || !validDate(r.date)) throw new Error('purchase returns: invalid header');
    linesValid(r.lines,'purchase returns');
  }
  for (const r of data.saleReturns) {
    if (r.settlement !== undefined && !['cash','due'].includes(r.settlement)) throw new Error('sales returns: invalid settlement');
    if (!r.customerId || !validDate(r.date) || !Array.isArray(r.lines) || !r.lines.length) throw new Error('sales returns: invalid header');
    for (const l of r.lines) if (!l.productId || !positive(l.quantity) || !money(l.refundUnitPrice) || !money(l.returnedUnitCost)) throw new Error('sales returns: invalid line');
  }
  assertReturnCaps(data.purchases,data.purchaseReturns,r=>r.purchaseId,'purchase returns');
  assertReturnCaps(data.sales,data.saleReturns,r=>r.saleId,'sales returns');
  const purchases = new Map(data.purchases.map(p=>[p.id,p]));
  const sales = new Map(data.sales.map(s=>[s.id,s]));
  for (const r of data.purchaseReturns) if (purchases.get(r.purchaseId)?.supplierId !== r.supplierId) throw new Error('purchase returns: supplier does not match source');
  for (const r of data.saleReturns) if (sales.get(r.saleId)?.customerId !== r.customerId) throw new Error('sales returns: customer does not match source');

  for (const a of data.adjustments) {
    if (!productIds.has(a.productId) || !Number.isFinite(a.quantityDelta) || a.quantityDelta === 0 || !validDate(a.date) || typeof a.reason !== 'string' || !a.reason.trim()) throw new Error('adjustments: invalid record');
  }
  for (const p of data.payments) {
    if (!p.partyId || !money(p.amount) || !validDate(p.date) || !p.sourceId ||
        !['in','out'].includes(p.direction) || !['cash','bank','other'].includes(p.method) ||
        !['sale','purchase','customer','supplier'].includes(p.sourceType)) throw new Error('payments: invalid record');
    if (p.sourceType === 'sale') {
      const source = sales.get(p.sourceId);
      if (p.direction !== 'in' || !source || source.customerId !== p.partyId) throw new Error('payments: invalid sale allocation');
    } else if (p.sourceType === 'purchase') {
      const source = purchases.get(p.sourceId);
      if (p.direction !== 'out' || !source || source.supplierId !== p.partyId) throw new Error('payments: invalid purchase allocation');
    } else if (p.sourceType === 'customer' && p.direction !== 'in') throw new Error('payments: invalid customer payment');
    else if (p.sourceType === 'supplier' && p.direction !== 'out') throw new Error('payments: invalid supplier payment');
  }
  const allocated = new Map<string, number>();
  for (const p of data.payments) {
    if (p.sourceType === 'sale' || p.sourceType === 'purchase') {
      const key = p.sourceType + ':' + p.sourceId;
      const next = (allocated.get(key) ?? 0) + p.amount;
      const source = p.sourceType === 'sale' ? sales.get(p.sourceId) : purchases.get(p.sourceId);
      if (!source) throw new Error('payments: missing source invoice');
      const cap = p.sourceType === 'sale'
        ? calculateSaleTotal(source as Sale) - data.saleReturns.filter(r=>r.saleId===p.sourceId).reduce((n,r)=>n+calculateSaleReturnTotal(r),0)
        : calculatePurchaseTotal(source as Purchase) - data.purchaseReturns.filter(r=>r.purchaseId===p.sourceId).reduce((n,r)=>n+calculatePurchaseReturnTotal(r),0);
      if (next > cap) throw new Error('payments: allocation exceeds invoice total');
      allocated.set(key, next);
    }
  }
  for (const e of (data.cashEntries ?? [])) if (!money(e.amount) || !validDate(e.date) || !['in','out'].includes(e.direction) || !e.sourceId || !e.source) throw new Error('cashbook: invalid entry');
  unique(data.cashEntries ?? [],'cashbook');
  for (const e of data.expenses) if (!money(e.amount) || !validDate(e.date) || typeof e.category !== 'string' || !e.category.trim()) throw new Error('expenses: invalid record');
  for (const docs of [data.purchases,data.purchaseReturns,data.sales,data.saleReturns]) {
    for (const doc of docs) for (const line of doc.lines) if (!productIds.has(line.productId)) throw new Error('document references unknown product');
  }
  for (const product of data.products) {
    const stock = calculateStock(product.id, data);
    if (!Number.isFinite(stock) || stock < 0) throw new Error('stock: transaction would make inventory negative');
  }
}

export function calculateStock(productId:Id,data:{purchases:Purchase[];purchaseReturns:PurchaseReturn[];sales:Sale[];saleReturns:SaleReturn[];adjustments:StockAdjustment[]}):number {
  const sum = (rows:Array<{lines:Array<{productId:string;quantity:number}>}>) => rows.reduce((n,row)=>n+row.lines.filter(l=>l.productId===productId).reduce((m,l)=>m+l.quantity,0),0);
  return sum(data.purchases)-sum(data.purchaseReturns)-sum(data.sales)+sum(data.saleReturns)+data.adjustments.filter(a=>a.productId===productId).reduce((n,a)=>n+a.quantityDelta,0);
}
export function calculateSaleTotal(sale:Sale):number { return Math.max(0,sale.lines.reduce((n,l)=>n+l.quantity*l.unitPrice,0)-(sale.discount ?? 0)); }
export function calculatePurchaseTotal(purchase:Purchase):number { return Math.max(0,purchase.lines.reduce((n,l)=>n+l.quantity*l.unitCost,0)-(purchase.discount ?? 0)); }
export function calculateSaleReturnTotal(ret:SaleReturn):number { return ret.lines.reduce((n,l)=>n+l.quantity*l.refundUnitPrice,0); }
export function calculatePurchaseReturnTotal(ret:PurchaseReturn):number { return ret.lines.reduce((n,l)=>n+l.quantity*l.unitCost,0); }
export function calculateCustomerBalance(id:Id,sales:Sale[],returns:SaleReturn[],payments:Payment[],openingBalance=0):number {
  return openingBalance + sales.filter(s=>s.customerId===id).reduce((n,s)=>n+calculateSaleTotal(s),0)
    - returns.filter(r=>r.customerId===id).reduce((n,r)=>n+calculateSaleReturnTotal(r),0)
    - payments.filter(p=>p.partyId===id&&p.direction==='in').reduce((n,p)=>n+p.amount,0);
}
export function calculateSupplierBalance(id:Id,purchases:Purchase[],returns:PurchaseReturn[],payments:Payment[],openingBalance=0):number {
  return openingBalance + purchases.filter(p=>p.supplierId===id).reduce((n,p)=>n+calculatePurchaseTotal(p),0)
    - returns.filter(r=>r.supplierId===id).reduce((n,r)=>n+calculatePurchaseReturnTotal(r),0)
    - payments.filter(p=>p.partyId===id&&p.direction==='out').reduce((n,p)=>n+p.amount,0);
}
/** Cashbook view including cash-settled returns. Due-settled returns change party balance only. */
export function calculateLedgerCashbook(data:{cashEntries:CashEntry[];saleReturns:SaleReturn[];purchaseReturns:PurchaseReturn[]}):{moneyIn:number;moneyOut:number;balance:number} {
  const automatic:CashEntry[] = [
    ...data.saleReturns.filter(r=>r.settlement==='cash').map(r=>({id:'sale-return:'+r.id,amount:calculateSaleReturnTotal(r),direction:'out' as const,date:r.date,source:'বিক্রয় রিটার্ন নগদ ফেরত',sourceId:r.id})),
    ...data.purchaseReturns.filter(r=>r.settlement==='cash').map(r=>({id:'purchase-return:'+r.id,amount:calculatePurchaseReturnTotal(r),direction:'in' as const,date:r.date,source:'ক্রয় রিটার্ন নগদ গ্রহণ',sourceId:r.id}))
  ];
  return calculateCashbook([...data.cashEntries,...automatic]);
}
export function calculateCashbook(entries:CashEntry[]):{moneyIn:number;moneyOut:number;balance:number} {
  unique(entries,'cashbook');
  for (const e of entries) if (!money(e.amount)||!validDate(e.date)||!['in','out'].includes(e.direction)||!e.sourceId||!e.source) throw new Error('cashbook: invalid entry');
  const moneyIn=entries.filter(e=>e.direction==='in').reduce((n,e)=>n+e.amount,0);
  const moneyOut=entries.filter(e=>e.direction==='out').reduce((n,e)=>n+e.amount,0);
  return {moneyIn,moneyOut,balance:moneyIn-moneyOut};
}
export function calculateProfitLoss(sales:Sale[],returns:SaleReturn[],expenses:Expense[]) {
  const grossSales=sales.reduce((n,s)=>n+calculateSaleTotal(s),0);
  const salesReturns=returns.reduce((n,r)=>n+calculateSaleReturnTotal(r),0);
  const costOfGoodsSold=sales.reduce((n,s)=>n+s.lines.reduce((m,l)=>m+l.quantity*l.unitCostAtSale,0),0);
  const returnedCost=returns.reduce((n,r)=>n+r.lines.reduce((m,l)=>m+l.quantity*l.returnedUnitCost,0),0);
  const totalExpenses=expenses.reduce((n,e)=>n+e.amount,0);
  const netSales=grossSales-salesReturns;
  const netCostOfGoodsSold=costOfGoodsSold-returnedCost;
  return {grossSales,salesReturns,netSales,costOfGoodsSold,returnedCost,netCostOfGoodsSold,totalExpenses,netProfit:netSales-netCostOfGoodsSold-totalExpenses};
}
