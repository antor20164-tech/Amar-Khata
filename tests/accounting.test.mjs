import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateStock, calculateSaleTotal, calculatePurchaseTotal,
  calculateCustomerBalance, calculateSupplierBalance, calculateCashbook,
  calculateProfitLoss, calculateLedgerCashbook, validateShopLedger
} from '../domain/shopAccounting.ts';

const purchase = { id:'p1', supplierId:'sup', date:'2027-01-01', lines:[{productId:'x',quantity:10,unitCost:500}] };
const sale = { id:'s1', customerId:'cus', date:'2027-01-02', lines:[{productId:'x',quantity:4,unitPrice:800,unitCostAtSale:500}] };
const pr = { id:'pr1', purchaseId:'p1', supplierId:'sup', date:'2027-01-03', lines:[{productId:'x',quantity:1,unitCost:500}] };
const sr = { id:'sr1', saleId:'s1', customerId:'cus', date:'2027-01-04', lines:[{productId:'x',quantity:1,refundUnitPrice:800,returnedUnitCost:500}] };

test('stock formula includes purchase, sale, both returns and adjustment', () => {
  assert.equal(calculateStock('x',{purchases:[purchase],purchaseReturns:[pr],sales:[sale],saleReturns:[sr],adjustments:[{id:'a',productId:'x',quantityDelta:-1,reason:'damage',date:'2027-01-05'}]}),5);
});
test('invoice totals use quantity times unit price', () => {
  assert.equal(calculateSaleTotal(sale),3200);
  assert.equal(calculatePurchaseTotal(purchase),5000);
});
test('party balances subtract returns and allocated payments', () => {
  assert.equal(calculateCustomerBalance('cus',[sale],[sr],[{id:'cp',partyId:'cus',amount:1000,date:'2027-01-05',direction:'in',method:'cash',sourceType:'sale',sourceId:'s1'}]),1400);
  assert.equal(calculateSupplierBalance('sup',[purchase],[pr],[{id:'sp',partyId:'sup',amount:2000,date:'2027-01-05',direction:'out',method:'bank',sourceType:'purchase',sourceId:'p1'}]),2500);
});
test('cashbook excludes invoices and counts only actual movements', () => {
  assert.deepEqual(calculateCashbook([{id:'1',amount:1000,direction:'in',date:'2027-01-01',source:'receipt',sourceId:'s1'},{id:'2',amount:300,direction:'out',date:'2027-01-02',source:'expense',sourceId:'e1'}]),{moneyIn:1000,moneyOut:300,balance:700});
});
test('profit reverses returned sale revenue and returned stock cost', () => {
  assert.deepEqual(calculateProfitLoss([sale],[sr],[{id:'e',amount:200,date:'2027-01-05',category:'rent',description:'shop rent'}]),{grossSales:3200,salesReturns:800,netSales:2400,costOfGoodsSold:2000,returnedCost:500,netCostOfGoodsSold:1500,totalExpenses:200,netProfit:700});
});
test('ledger rejects duplicate IDs and missing source documents', () => {
  const base={products:[{id:'x',name:'Rice',categoryId:'c',unitId:'kg',active:true}],purchases:[purchase],purchaseReturns:[pr],sales:[sale],saleReturns:[sr],adjustments:[],payments:[],expenses:[]};
  assert.doesNotThrow(()=>validateShopLedger(base));
  assert.throws(()=>validateShopLedger({...base,purchases:[purchase,purchase]}),/duplicate/);
  assert.throws(()=>validateShopLedger({...base,saleReturns:[{...sr,saleId:'missing'}]}),/missing source/);
});

test('returns cannot exceed original invoice quantities or change party', () => {
  const base={products:[{id:'x',name:'Rice',categoryId:'c',unitId:'kg',active:true}],purchases:[purchase],purchaseReturns:[pr],sales:[sale],saleReturns:[sr],adjustments:[],payments:[],expenses:[]};
  assert.throws(()=>validateShopLedger({...base,saleReturns:[{...sr,lines:[{...sr.lines[0],quantity:5}]}]}),/exceeds source invoice/);
  assert.throws(()=>validateShopLedger({...base,saleReturns:[{...sr,customerId:'other'}]}),/customer does not match/);
  assert.throws(()=>validateShopLedger({...base,purchaseReturns:[{...pr,supplierId:'other'}]}),/supplier does not match/);
});
test('monetary inputs must be safe integer poisha values', () => {
  const base={products:[{id:'x',name:'Rice',categoryId:'c',unitId:'kg',active:true}],purchases:[purchase],purchaseReturns:[pr],sales:[sale],saleReturns:[sr],adjustments:[],payments:[],expenses:[]};
  assert.throws(()=>validateShopLedger({...base,sales:[{...sale,lines:[{...sale.lines[0],unitPrice:10.5}]}]}),/invalid line/);
  assert.throws(()=>validateShopLedger({...base,expenses:[{id:'e',amount:100.25,date:'2027-01-01',category:'rent',description:'rent'}]}),/expenses/);
});

test('invoice payments cannot exceed the source invoice total', () => {
  const base={products:[{id:'x',name:'Rice',categoryId:'c',unitId:'kg',active:true}],purchases:[purchase],purchaseReturns:[pr],sales:[sale],saleReturns:[sr],adjustments:[],expenses:[]};
  const overpaid=[{id:'pay1',partyId:'cus',amount:3201,date:'2027-01-05',direction:'in',method:'cash',sourceType:'sale',sourceId:'s1'}];
  assert.throws(()=>validateShopLedger({...base,payments:overpaid}),/exceeds invoice total/);
});


test('invoice payment cap is reduced by linked returns', () => {
  const base={products:[{id:'x',name:'Rice',categoryId:'c',unitId:'kg',active:true}],purchases:[purchase],purchaseReturns:[pr],sales:[sale],saleReturns:[sr],adjustments:[],expenses:[]};
  const paidAfterReturn=[{id:'pay1',partyId:'cus',amount:2401,date:'2027-01-05',direction:'in',method:'cash',sourceType:'sale',sourceId:'s1'}];
  assert.throws(()=>validateShopLedger({...base,payments:paidAfterReturn}),/exceeds invoice total/);
});
test('ledger rejects adjustments that would make stock negative', () => {
  const base={products:[{id:'x',name:'Rice',categoryId:'c',unitId:'kg',active:true}],purchases:[purchase],purchaseReturns:[pr],sales:[sale],saleReturns:[sr],adjustments:[],payments:[],expenses:[]};
  assert.throws(()=>validateShopLedger({...base,adjustments:[{id:'a',productId:'x',quantityDelta:-7,reason:'correction',date:'2027-01-06'}]}),/negative/);
});

test('multi-product invoices total every line and subtract invoice discount', () => {
  const multiSale={id:'sm',customerId:'cus',date:'2027-01-07',discount:300,lines:[
    {productId:'x',quantity:2,unitPrice:800,unitCostAtSale:500},
    {productId:'y',quantity:3,unitPrice:200,unitCostAtSale:100}
  ]};
  const multiPurchase={id:'pm',supplierId:'sup',date:'2027-01-07',discount:100,lines:[
    {productId:'x',quantity:2,unitCost:500},
    {productId:'y',quantity:3,unitCost:200}
  ]};
  assert.equal(calculateSaleTotal(multiSale),1900);
  assert.equal(calculatePurchaseTotal(multiPurchase),1500);
});

test('opening customer and supplier balances are included in due calculations', () => {
  assert.equal(calculateCustomerBalance('cus',[sale],[sr],[],750),3150);
  assert.equal(calculateSupplierBalance('sup',[purchase],[pr],[],900),5400);
});
test('party master records require valid contact and non-negative opening due', () => {
  const base={products:[{id:'x',name:'Rice',categoryId:'c',unitId:'kg',active:true}],purchases:[purchase],purchaseReturns:[pr],sales:[sale],saleReturns:[sr],adjustments:[],payments:[],expenses:[]};
  assert.throws(()=>validateShopLedger({...base,parties:[{id:'cus',type:'supplier',name:'Wrong type',phone:'',address:'',openingBalance:0,active:true}]}),/customer master record missing/);
  assert.throws(()=>validateShopLedger({...base,parties:[{id:'cus',type:'customer',name:'',phone:'',address:'',openingBalance:-1,active:true}]}),/invalid party/);
});

test('cash-settled sales and purchase returns automatically update cashbook in opposite directions', () => {
  const saleCash={...sr,id:'sr-cash',settlement:'cash'};
  const purchaseCash={...pr,id:'pr-cash',settlement:'cash'};
  assert.deepEqual(calculateLedgerCashbook({cashEntries:[],saleReturns:[saleCash],purchaseReturns:[purchaseCash]}),{moneyIn:500,moneyOut:800,balance:-300});
});
test('due-settled returns adjust balances without changing cashbook', () => {
  assert.deepEqual(calculateLedgerCashbook({cashEntries:[],saleReturns:[sr],purchaseReturns:[pr]}),{moneyIn:0,moneyOut:0,balance:0});
});
test('cashbook return entries are derived once and never duplicated in stored entries', () => {
  const ret={...sr,id:'sr-once',settlement:'cash'};
  const result=calculateLedgerCashbook({cashEntries:[],saleReturns:[ret,ret],purchaseReturns:[]});
  assert.equal(result.moneyOut,1600);
});
