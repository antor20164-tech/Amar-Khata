import React, { useEffect, useMemo, useState } from 'react';
import { emptyShopLedger, loadShopLedger, saveShopLedger, type ShopLedger } from './domain/shopLedgerStorage';
import { calculateStock, calculateProfitLoss, calculateCashbook, calculateLedgerCashbook } from './domain/shopAccounting';
import { generateId, formatCurrency } from './utils/formatters';
import CatalogManagement from './CatalogManagement';
import PartyManagement from './PartyManagement';

type DraftLine = { productId: string; quantity: number; unitPrice: number };
type Tab = 'products' | 'parties' | 'stock' | 'purchase' | 'sale' | 'payments' | 'returns' | 'expense' | 'cash' | 'summary';
const money = (value:number) => Math.round(value * 100);

export default function ShopManagement() {
  const [ledger,setLedger]=useState<ShopLedger>(emptyShopLedger());
  const [tab,setTab]=useState<Tab>('products');
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [name,setName]=useState('');
  const [category,setCategory]=useState('cat-general');
  const [unit,setUnit]=useState('unit-piece');
  const [party,setParty]=useState('');
  const [amount,setAmount]=useState('');
  const [productId,setProductId]=useState('');
  const [qty,setQty]=useState('');
  const [price,setPrice]=useState('');
  const [reason,setReason]=useState('');
  const [sourceId,setSourceId]=useState('');
  const [paymentKind,setPaymentKind]=useState<'sale'|'purchase'>('sale');
  const [expenseCategory,setExpenseCategory]=useState('দোকান খরচ');
  const [expenseDescription,setExpenseDescription]=useState('');
  const [cashDirection,setCashDirection]=useState<'in'|'out'>('in');
  const [draftLines,setDraftLines]=useState<DraftLine[]>([]);
  const [discount,setDiscount]=useState('0');
  const [returnSettlement,setReturnSettlement]=useState<'cash'|'due'>('due');

  useEffect(()=> {
    try { setLedger(loadShopLedger(localStorage)); }
    catch(e) { setError(e instanceof Error ? e.message : 'ডেটা পড়া যায়নি'); }
  },[]);
  useEffect(()=>{
    const refreshFromCloud=()=>{try{setLedger(loadShopLedger(localStorage));setError('');setMessage('অন্য ডিভাইসের আপডেট সিঙ্ক হয়েছে');}catch(e){setError(e instanceof Error?e.message:'ক্লাউড ডেটা পড়া যায়নি');}};
    window.addEventListener('amar-khata-cloud-updated',refreshFromCloud);
    return ()=>window.removeEventListener('amar-khata-cloud-updated',refreshFromCloud);
  },[]);
  const persist=(next:ShopLedger)=>{
    try { saveShopLedger(localStorage,next); setLedger(next); setError(''); setMessage('তথ্য সংরক্ষণ হয়েছে'); }
    catch(e) { setError(e instanceof Error ? e.message : 'সংরক্ষণ ব্যর্থ'); }
  };
  const stock=(id:string)=>calculateStock(id,ledger);
  const selected=ledger.products.find(p=>p.id===productId);
  const paymentSource=paymentKind==='sale'?ledger.sales.find(d=>d.id===sourceId):ledger.purchases.find(d=>d.id===sourceId);
  const paymentGross=paymentSource?paymentSource.lines.reduce((n,l)=>n+l.quantity*('unitPrice' in l?l.unitPrice:l.unitCost),0):0;
  const paymentReturns=paymentKind==='sale'?ledger.saleReturns.filter(r=>r.saleId===sourceId).reduce((n,r)=>n+r.lines.reduce((m,l)=>m+l.quantity*l.refundUnitPrice,0),0):ledger.purchaseReturns.filter(r=>r.purchaseId===sourceId).reduce((n,r)=>n+r.lines.reduce((m,l)=>m+l.quantity*l.unitCost,0),0);
  const paymentPaid=ledger.payments.filter(p=>p.sourceId===sourceId&&p.sourceType===paymentKind).reduce((n,p)=>n+p.amount,0);
  const paymentDue=Math.max(0,paymentGross-paymentReturns-paymentPaid);
  const tabs:[Tab,string][]=[['products','পণ্য'],['parties','কাস্টমার/সাপ্লায়ার'],['stock','স্টক'],['purchase','ক্রয়'],['sale','বিক্রয়'],['payments','পেমেন্ট'],['returns','রিটার্ন'],['expense','খরচ'],['cash','ক্যাশবুক'],['summary','রিপোর্ট']];
  const addProduct=(e:React.FormEvent)=>{
    e.preventDefault();
    if(!name.trim()) return setError('পণ্যের নাম লিখুন');
    if(!ledger.categories.some(x=>x.id===category&&x.active)||!ledger.units.some(x=>x.id===unit&&x.active)) return setError('সক্রিয় ক্যাটাগরি ও ইউনিট নির্বাচন করুন');
    const next={...ledger,products:[...ledger.products,{id:generateId(),name:name.trim(),categoryId:category,unitId:unit,active:true}]};
    persist(next); setName('');
  };
  const addAdjustment=(e:React.FormEvent)=>{
    e.preventDefault();
    const q=Number(qty);
    if(!selected||!Number.isFinite(q)||q===0||!reason.trim()) return setError('পণ্য, পরিমাণ ও কারণ সঠিকভাবে দিন');
    persist({...ledger,adjustments:[...ledger.adjustments,{id:generateId(),productId,quantityDelta:q,reason:reason.trim(),date:new Date().toISOString()}]});
    setQty('');setReason('');
  };
  const addDocument=(kind:'purchase'|'sale')=>(e:React.FormEvent)=>{
    e.preventDefault();
    if(!party.trim()||draftLines.length===0) return setError('ক্রেতা/সরবরাহকারী ও অন্তত একটি পণ্য দিন');
    const partyRecord=ledger.parties.find(p=>p.id===party&&p.type===(kind==='sale'?'customer':'supplier')&&p.active);
    if(!partyRecord) return setError('মাস্টার তালিকা থেকে সক্রিয় কাস্টমার/সাপ্লায়ার নির্বাচন করুন');
    const invoiceDiscount=money(Number(discount));
    const subtotal=draftLines.reduce((n,l)=>n+l.quantity*l.unitPrice,0);
    if(!Number.isSafeInteger(invoiceDiscount)||invoiceDiscount<0||invoiceDiscount>subtotal) return setError('ছাড় ইনভয়েসের মোট দরের মধ্যে হতে হবে');
    if(kind==='sale') {
      for(const line of draftLines) {
        const available=stock(line.productId);
        const reserved=draftLines.filter(x=>x.productId===line.productId).reduce((n,x)=>n+x.quantity,0);
        if(reserved>available) return setError('পর্যাপ্ত স্টক নেই');
      }
    }
    const date=new Date().toISOString();
    if(kind==='purchase') {
      const doc={id:generateId(),supplierId:partyRecord.id,date,discount:invoiceDiscount,lines:draftLines.map(l=>({productId:l.productId,quantity:l.quantity,unitCost:l.unitPrice}))};
      persist({...ledger,purchases:[...ledger.purchases,doc]});
    } else {
      const saleLines=draftLines.map(l=>{
        const purchasedQty=ledger.purchases.reduce((n,d)=>n+d.lines.filter(x=>x.productId===l.productId).reduce((m,x)=>m+x.quantity,0),0);
        const purchasedValue=ledger.purchases.reduce((n,d)=>n+d.lines.filter(x=>x.productId===l.productId).reduce((m,x)=>m+x.quantity*x.unitCost,0),0);
        const returnedQty=ledger.purchaseReturns.reduce((n,d)=>n+d.lines.filter(x=>x.productId===l.productId).reduce((m,x)=>m+x.quantity,0),0);
        const returnedValue=ledger.purchaseReturns.reduce((n,d)=>n+d.lines.filter(x=>x.productId===l.productId).reduce((m,x)=>m+x.quantity*x.unitCost,0),0);
        const netQty=purchasedQty-returnedQty, netValue=purchasedValue-returnedValue;
        if(netQty<=0||netValue<=0) throw new Error('এই পণ্যের কার্যকর ক্রয়মূল্য নেই; ক্রয়/রিটার্ন যাচাই করুন');
        return {...l,unitCostAtSale:Math.round(netValue/netQty)};
      });
      const doc={id:generateId(),customerId:partyRecord.id,date,discount:invoiceDiscount,lines:saleLines};
      persist({...ledger,sales:[...ledger.sales,doc]});
    }
    setDraftLines([]);setQty('');setPrice('');setParty('');setDiscount('0');setProductId('');
  };
  const addDraftLine=()=>{
    const q=Number(qty), unitPrice=money(Number(price));
    if(!selected||!Number.isFinite(q)||q<=0||!Number.isSafeInteger(unitPrice)||unitPrice<=0) return setError('পণ্য, পরিমাণ ও একক দর সঠিকভাবে দিন');
    if(tab==='sale') {
      const reserved=draftLines.filter(x=>x.productId===productId).reduce((n,x)=>n+x.quantity,0);
      if(reserved+q>stock(productId)) return setError('পর্যাপ্ত স্টক নেই');
    }
    setDraftLines(prev=>[...prev,{productId,quantity:q,unitPrice}]);
    setQty('');setPrice('');setError('');
  };
  const totalStock=useMemo(()=>ledger.products.reduce((n,p)=>n+stock(p.id),0),[ledger]);
  const cashbookEntries=[...ledger.cashEntries,...ledger.payments.filter(p=>p.method==='cash').map(p=>({id:'payment:'+p.id,amount:p.amount,direction:p.direction,date:p.date,source:p.sourceType==='sale'?'ক্রেতার পেমেন্ট':p.sourceType==='purchase'?'সরবরাহকারী পেমেন্ট':p.sourceType,sourceId:p.id}))];
  return <div className="p-4 pb-28 space-y-4">
    <div className="bg-white rounded-2xl p-4 shadow-sm">
      <h2 className="text-xl font-black text-gray-800">স্মার্ট দোকান ব্যবস্থাপনা</h2>
      <p className="text-xs text-gray-500 mt-1">পণ্য, স্টক, ক্রয়, বিক্রয় ও ক্যাশবুক ব্যবস্থাপনা</p>
      <div className="flex gap-2 overflow-x-auto mt-4">{tabs.map(([key,label])=><button key={key} onClick={()=>setTab(key)} className={`shrink-0 px-4 py-2 rounded-xl text-sm font-bold ${tab===key?'bg-blue-600 text-white':'bg-gray-100 text-gray-600'}`}>{label}</button>)}</div>
    </div>
    {error&&<div role="alert" className="p-3 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>}
    {message&&<div className="p-3 rounded-xl bg-green-50 text-green-700 text-sm">{message}</div>}
    {tab==='products'&&<section className="bg-white rounded-2xl p-4 space-y-3">
      <h3 className="font-black">নতুন পণ্য যোগ</h3>
      <form onSubmit={addProduct} className="grid grid-cols-1 gap-3">
        <input value={name} onChange={e=>setName(e.target.value)} placeholder="পণ্যের নাম" className="border rounded-xl p-3"/>
        <div className="grid grid-cols-2 gap-2"><select value={category} onChange={e=>setCategory(e.target.value)} className="border rounded-xl p-3"><option value="">ক্যাটাগরি নির্বাচন</option>{ledger.categories.filter(x=>x.active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select><select value={unit} onChange={e=>setUnit(e.target.value)} className="border rounded-xl p-3"><option value="">ইউনিট নির্বাচন</option>{ledger.units.filter(x=>x.active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
        <button className="bg-blue-600 text-white p-3 rounded-xl font-bold">পণ্য সংরক্ষণ</button>
      </form>
      <div className="divide-y">{ledger.products.map(p=><div key={p.id} className="py-3 flex justify-between gap-2"><div><b>{p.name}</b><p className="text-xs text-gray-500">{ledger.categories.find(x=>x.id===p.categoryId)?.name ?? p.categoryId} · {ledger.units.find(x=>x.id===p.unitId)?.name ?? p.unitId}</p></div><span className="font-bold">{stock(p.id)} {p.unitId}</span></div>)}</div>
    </section>}
    {tab==='products'&&<CatalogManagement ledger={ledger} onSave={persist}/>}
    {tab==='parties'&&<PartyManagement ledger={ledger} onSave={persist}/>}
    {tab==='stock'&&<section className="bg-white rounded-2xl p-4 space-y-3">
      <h3 className="font-black">স্টক সমন্বয়</h3>
      <form onSubmit={addAdjustment} className="space-y-3">
        <select value={productId} onChange={e=>setProductId(e.target.value)} className="w-full border rounded-xl p-3"><option value="">পণ্য নির্বাচন</option>{ledger.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <input type="number" step="any" value={qty} onChange={e=>setQty(e.target.value)} placeholder="পরিমাণ (+ যোগ / - কম)" className="w-full border rounded-xl p-3"/>
        <input value={reason} onChange={e=>setReason(e.target.value)} placeholder="সমন্বয়ের কারণ" className="w-full border rounded-xl p-3"/>
        <button className="w-full bg-blue-600 text-white p-3 rounded-xl font-bold">সমন্বয় সংরক্ষণ</button>
      </form>
      <p className="text-xs text-gray-500">বর্তমান স্টক: {selected?stock(selected.id):'—'}</p>
    </section>}
    {(tab==='purchase'||tab==='sale')&&<section className="bg-white rounded-2xl p-4 space-y-3">
      <h3 className="font-black">{tab==='purchase'?'নতুন ক্রয় ইনভয়েস':'নতুন বিক্রয় ইনভয়েস'}</h3>
      <select value={party} onChange={e=>setParty(e.target.value)} className="w-full border rounded-xl p-3"><option value="">{tab==='purchase'?'সাপ্লায়ার নির্বাচন':'কাস্টমার নির্বাচন'}</option>{ledger.parties.filter(p=>p.type===(tab==='sale'?'customer':'supplier')&&p.active).map(p=><option key={p.id} value={p.id}>{p.name}{p.phone?' · '+p.phone:''}</option>)}</select>
      <div className="rounded-xl border p-3 space-y-3">
        <b>ইনভয়েসে পণ্য যোগ করুন</b>
        <select value={productId} onChange={e=>setProductId(e.target.value)} className="w-full border rounded-xl p-3"><option value="">পণ্য নির্বাচন</option>{ledger.products.map(p=><option key={p.id} value={p.id}>{p.name} ({p.unitId}, স্টক {stock(p.id)})</option>)}</select>
        <div className="grid grid-cols-2 gap-2"><input type="number" step="any" min="0.000001" value={qty} onChange={e=>setQty(e.target.value)} placeholder="পরিমাণ" className="border rounded-xl p-3"/><input type="number" step="0.01" min="0.01" value={price} onChange={e=>setPrice(e.target.value)} placeholder="একক দর ৳" className="border rounded-xl p-3"/></div>
        <button type="button" onClick={addDraftLine} className="w-full bg-gray-100 text-gray-800 p-3 rounded-xl font-bold">+ ইনভয়েসে পণ্য যোগ</button>
      </div>
      {draftLines.length>0&&<div className="space-y-2"><b>ইনভয়েসের পণ্য ({draftLines.length})</b>{draftLines.map((line,index)=>{const p=ledger.products.find(x=>x.id===line.productId);return <div key={index} className="flex justify-between items-center gap-2 border-b py-2 text-sm"><span className="min-w-0">{p?.name} · {line.quantity} × {formatCurrency(line.unitPrice/100)}</span><b>{formatCurrency(line.quantity*line.unitPrice/100)}</b><button type="button" onClick={()=>setDraftLines(prev=>prev.filter((_,i)=>i!==index))} className="text-red-600">বাদ</button></div>})}</div>}
      <div className="grid grid-cols-2 gap-2"><label className="text-sm">ছাড় (৳)<input type="number" min="0" step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)} className="w-full border rounded-xl p-3"/></label><div className="text-sm self-end rounded-xl bg-blue-50 p-3">মোট: <b>{formatCurrency(Math.max(0,draftLines.reduce((n,l)=>n+l.quantity*l.unitPrice,0)-money(Number(discount)))/100)}</b></div></div>
      <button type="button" onClick={()=>{const formEvent={preventDefault:()=>{}} as React.FormEvent;addDocument(tab)(formEvent);}} className="w-full bg-blue-600 text-white p-3 rounded-xl font-bold">{tab==='purchase'?'সম্পূর্ণ ক্রয় ইনভয়েস সংরক্ষণ':'সম্পূর্ণ বিক্রয় ইনভয়েস সংরক্ষণ'}</button>
      <p className="text-xs text-gray-500">একই ইনভয়েসে একাধিক পণ্য যোগ, বাদ, পরিমাণ, একক দর ও ইনভয়েস ছাড় দিয়ে মোট হিসাব করা যাবে।</p>
    </section>}
    {tab==='payments'&&<section className="bg-white rounded-2xl p-4 space-y-3">
      <h3 className="font-black">ক্রেতা / সরবরাহকারী পেমেন্ট</h3>
      <select value={paymentKind} onChange={e=>setPaymentKind(e.target.value as 'sale'|'purchase')} className="w-full border rounded-xl p-3"><option value="sale">ক্রেতার জমা</option><option value="purchase">সরবরাহকারীকে পরিশোধ</option></select>
      <select value={sourceId} onChange={e=>setSourceId(e.target.value)} className="w-full border rounded-xl p-3"><option value="">ইনভয়েস নির্বাচন</option>{(paymentKind==='sale'?ledger.sales:ledger.purchases).map(d=><option key={d.id} value={d.id}>{ledger.parties.find(p=>p.id===('customerId' in d ? d.customerId : d.supplierId))?.name ?? ('customerId' in d ? d.customerId : d.supplierId)} · {new Date(d.date).toLocaleDateString('bn-BD')}</option>)}</select>
      <input type="number" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="পেমেন্টের পরিমাণ ৳" className="w-full border rounded-xl p-3"/>
      {paymentSource&&<p className="text-sm text-blue-700">ইনভয়েসের বাকি: {formatCurrency(paymentDue/100)}</p>}
      <button onClick={()=>{const v=money(Number(amount));const sale=paymentKind==='sale'?ledger.sales.find(x=>x.id===sourceId):undefined;const purchase=paymentKind==='purchase'?ledger.purchases.find(x=>x.id===sourceId):undefined;const partyId=sale?.customerId??purchase?.supplierId;if(!partyId||!Number.isSafeInteger(v)||v<=0)return setError('ইনভয়েস ও পেমেন্টের পরিমাণ দিন');const payment={id:generateId(),partyId,amount:v,date:new Date().toISOString(),direction:paymentKind==='sale'?'in' as const:'out' as const,method:'cash' as const,sourceType:paymentKind,sourceId};persist({...ledger,payments:[...ledger.payments,payment]});setAmount('');}}>পেমেন্ট সংরক্ষণ</button>
      <p className="text-xs text-gray-500">একই ইনভয়েসে একাধিক আংশিক পেমেন্ট যোগ করা যায়। বাকি হিসাব ইনভয়েসের মোট থেকে পেমেন্ট বাদ দিয়ে নির্ণয় করা হয়।</p>
    </section>}
    {tab==='returns'&&<section className="bg-white rounded-2xl p-4 space-y-3">
      <h3 className="font-black">বিক্রয় / ক্রয় রিটার্ন</h3>
      <select value={sourceId} onChange={e=>setSourceId(e.target.value)} className="w-full border rounded-xl p-3"><option value="">মূল ইনভয়েস নির্বাচন</option>{ledger.sales.map(d=><option key={d.id} value={'sale:'+d.id}>বিক্রয় · {ledger.parties.find(p=>p.id===d.customerId)?.name??d.customerId} · {new Date(d.date).toLocaleDateString('bn-BD')}</option>)}{ledger.purchases.map(d=><option key={d.id} value={'purchase:'+d.id}>ক্রয় · {ledger.parties.find(p=>p.id===d.supplierId)?.name??d.supplierId} · {new Date(d.date).toLocaleDateString('bn-BD')}</option>)}</select>
      <select value={productId} onChange={e=>setProductId(e.target.value)} className="w-full border rounded-xl p-3"><option value="">পণ্য নির্বাচন</option>{ledger.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
      <input type="number" step="any" value={qty} onChange={e=>setQty(e.target.value)} placeholder="ফেরতের পরিমাণ" className="w-full border rounded-xl p-3"/>
      <input type="number" step="0.01" value={price} onChange={e=>setPrice(e.target.value)} placeholder="প্রতি ইউনিট ফেরত মূল্য ৳" className="w-full border rounded-xl p-3"/>
      <select value={returnSettlement} onChange={e=>setReturnSettlement(e.target.value as 'cash'|'due')} className="w-full border rounded-xl p-3"><option value="due">বকেয়া/পাওনা সমন্বয় (নগদ নয়)</option><option value="cash">নগদ ফেরত/নগদ গ্রহণ</option></select>
      <button onClick={()=>{const [kind,id]=sourceId.split(':');const q=Number(qty),v=money(Number(price));if(!id||!productId||q<=0||!Number.isSafeInteger(v)||v<=0)return setError('সঠিক ইনভয়েস, পণ্য, পরিমাণ ও মূল্য দিন');if(kind==='sale'){const source=ledger.sales.find(x=>x.id===id);const original=source?.lines.filter(l=>l.productId===productId).reduce((n,l)=>n+l.quantity,0)??0;const already=ledger.saleReturns.filter(x=>x.saleId===id).flatMap(x=>x.lines).filter(l=>l.productId===productId).reduce((n,l)=>n+l.quantity,0);if(q>original-already)return setError('মূল বিক্রয়ের অবশিষ্ট পরিমাণের বেশি ফেরত দেওয়া যাবে না');const cost=source?.lines.find(l=>l.productId===productId)?.unitCostAtSale??0;const ret={id:generateId(),saleId:id,customerId:source!.customerId,date:new Date().toISOString(),settlement:returnSettlement,lines:[{productId,quantity:q,refundUnitPrice:v,returnedUnitCost:cost}]};persist({...ledger,saleReturns:[...ledger.saleReturns,ret]});}else{const source=ledger.purchases.find(x=>x.id===id);const original=source?.lines.filter(l=>l.productId===productId).reduce((n,l)=>n+l.quantity,0)??0;const already=ledger.purchaseReturns.filter(x=>x.purchaseId===id).flatMap(x=>x.lines).filter(l=>l.productId===productId).reduce((n,l)=>n+l.quantity,0);if(q>original-already)return setError('মূল ক্রয়ের অবশিষ্ট পরিমাণের বেশি ফেরত দেওয়া যাবে না');const originalLine=source?.lines.find(l=>l.productId===productId);if(!originalLine)return setError('মূল ইনভয়েসে পণ্যটি নেই');const ret={id:generateId(),purchaseId:id,supplierId:source!.supplierId,date:new Date().toISOString(),settlement:returnSettlement,lines:[{productId,quantity:q,unitCost:originalLine.unitCost}]};persist({...ledger,purchaseReturns:[...ledger.purchaseReturns,ret]});}setQty('');setPrice('');}}>রিটার্ন সংরক্ষণ</button>
      <p className="text-xs text-gray-500">রিটার্ন সংরক্ষণে স্টক, কাস্টমার পাওনা/সাপ্লায়ার দেনা ও লাভ-ক্ষতি স্বয়ংক্রিয়ভাবে পুনর্গণনা হয়। নগদ নির্বাচন করলে ক্যাশবুকেও স্বয়ংক্রিয় এন্ট্রি হয়; বকেয়া সমন্বয়ে নগদ পরিবর্তন হয় না।</p>
    </section>}
    {tab==='expense'&&<section className="bg-white rounded-2xl p-4 space-y-3">
      <h3 className="font-black">খরচ এন্ট্রি</h3>
      <input value={expenseCategory} onChange={e=>setExpenseCategory(e.target.value)} placeholder="খরচের ক্যাটাগরি" className="w-full border rounded-xl p-3"/>
      <input value={expenseDescription} onChange={e=>setExpenseDescription(e.target.value)} placeholder="খরচের বিবরণ" className="w-full border rounded-xl p-3"/>
      <input type="number" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="টাকার পরিমাণ ৳" className="w-full border rounded-xl p-3"/>
      <button onClick={()=>{const v=money(Number(amount));if(!Number.isSafeInteger(v)||v<=0||!expenseCategory.trim())return setError('সঠিক খরচের তথ্য দিন');persist({...ledger,expenses:[...ledger.expenses,{id:generateId(),amount:v,date:new Date().toISOString(),category:expenseCategory.trim(),description:expenseDescription.trim()}]});setAmount('');setExpenseDescription('');}}>খরচ সংরক্ষণ</button>
      <p className="text-sm text-gray-600">মোট খরচ: {formatCurrency(ledger.expenses.reduce((n,x)=>n+x.amount,0)/100)}</p>
    </section>}
    {tab==='cash'&&<section className="bg-white rounded-2xl p-4 space-y-3">
      <h3 className="font-black">ক্যাশবুক</h3>
      <select value={cashDirection} onChange={e=>setCashDirection(e.target.value as 'in'|'out')} className="w-full border rounded-xl p-3"><option value="in">নগদ জমা</option><option value="out">নগদ খরচ</option></select>
      <input value={reason} onChange={e=>setReason(e.target.value)} placeholder="বিবরণ / উৎস" className="w-full border rounded-xl p-3"/>
      <input type="number" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="টাকার পরিমাণ ৳" className="w-full border rounded-xl p-3"/>
      <button onClick={()=>{const v=money(Number(amount));if(!reason.trim()||!Number.isSafeInteger(v)||v<=0)return setError('সঠিক ক্যাশ এন্ট্রি দিন');const entry={id:generateId(),amount:v,direction:cashDirection,date:new Date().toISOString(),source:reason.trim(),sourceId:generateId()};persist({...ledger,cashEntries:[...ledger.cashEntries,entry]});setAmount('');setReason('');}}>ক্যাশ এন্ট্রি সংরক্ষণ</button>
      <p className="text-sm">জমা: {formatCurrency(calculateLedgerCashbook(ledger).moneyIn/100)} · খরচ: {formatCurrency(calculateLedgerCashbook(ledger).moneyOut/100)} · ব্যালেন্স: {formatCurrency(calculateLedgerCashbook(ledger).balance/100)}</p><div className="divide-y">{ledger.cashEntries.map(x=><div key={x.id} className="py-2 flex justify-between text-sm"><span>{x.source}</span><b>{x.direction==='in'?'+':'−'}{formatCurrency(x.amount/100)}</b></div>)}</div>
    </section>}
    {tab==='summary'&&<section className="bg-white rounded-2xl p-4 space-y-3">
      <h3 className="font-black">দোকানের সারাংশ</h3>
      <div className="grid grid-cols-2 gap-3"><div className="bg-blue-50 p-3 rounded-xl"><small>পণ্য</small><p className="text-xl font-black">{ledger.products.length}</p></div><div className="bg-emerald-50 p-3 rounded-xl"><small>মোট ইউনিট স্টক</small><p className="text-xl font-black">{totalStock}</p></div><div className="bg-gray-50 p-3 rounded-xl"><small>ক্রয় ইনভয়েস</small><p className="text-xl font-black">{ledger.purchases.length}</p></div><div className="bg-gray-50 p-3 rounded-xl"><small>বিক্রয় ইনভয়েস</small><p className="text-xl font-black">{ledger.sales.length}</p></div></div>
      <p className="text-xs text-gray-600">খরচ: {formatCurrency(ledger.expenses.reduce((n,e)=>n+e.amount,0)/100)}</p><p className="text-xs text-gray-600">রিটার্ন: বিক্রয় {ledger.saleReturns.length} · ক্রয় {ledger.purchaseReturns.length}</p><div className="border-t pt-3"><b>লাভ-ক্ষতির হিসাব (পোস্টকৃত বিক্রয়)</b><p className="text-sm">নিট বিক্রয়: {formatCurrency(calculateProfitLoss(ledger.sales,ledger.saleReturns,ledger.expenses).netSales/100)}</p><p className="text-sm">বিক্রিত পণ্যের খরচ: {formatCurrency(calculateProfitLoss(ledger.sales,ledger.saleReturns,ledger.expenses).netCostOfGoodsSold/100)}</p><p className="text-sm font-black">নিট লাভ: {formatCurrency(calculateProfitLoss(ledger.sales,ledger.saleReturns,ledger.expenses).netProfit/100)}</p></div><p className="text-xs text-gray-500">নোট: বিক্রয়ের COGS বর্তমান গড় ক্রয়মূল্যের ভিত্তিতে এন্ট্রির সময় রেকর্ড হয়; রিটার্ন ও খরচ প্রতিফলিত হয়।</p>
    </section>}
  </div>;
}
