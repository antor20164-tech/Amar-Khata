import React, { useState } from 'react';
import type { ShopLedger } from './domain/shopLedgerStorage';
import { generateId } from './utils/formatters';

type Props = { ledger: ShopLedger; onSave: (next: ShopLedger) => void };

export default function CatalogManagement({ ledger, onSave }: Props) {
  const [categoryName, setCategoryName] = useState('');
  const [unitName, setUnitName] = useState('');
  const [categoryDrafts, setCategoryDrafts] = useState<Record<string,string>>({});
  const [unitDrafts, setUnitDrafts] = useState<Record<string,string>>({});
  const [error, setError] = useState('');

  const addCategory = () => {
    const name = categoryName.trim();
    if (!name) return setError('ক্যাটাগরির নাম লিখুন');
    if (ledger.categories.some(x => x.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) return setError('এই ক্যাটাগরি আগে থেকেই আছে');
    onSave({...ledger, categories:[...ledger.categories,{id:generateId(),name,active:true}]});
    setCategoryName(''); setError('');
  };
  const addUnit = () => {
    const name = unitName.trim();
    if (!name) return setError('ইউনিটের নাম লিখুন');
    if (ledger.units.some(x => x.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) return setError('এই ইউনিট আগে থেকেই আছে');
    onSave({...ledger, units:[...ledger.units,{id:generateId(),name,active:true}]});
    setUnitName(''); setError('');
  };
  const saveCategory = (id:string) => {
    const name = (categoryDrafts[id] ?? ledger.categories.find(x=>x.id===id)?.name ?? '').trim();
    if (!name) return setError('ক্যাটাগরির নাম খালি রাখা যাবে না');
    if (ledger.categories.some(x => x.id!==id && x.name.trim().toLocaleLowerCase()===name.toLocaleLowerCase())) return setError('এই নামে অন্য ক্যাটাগরি আছে');
    onSave({...ledger,categories:ledger.categories.map(x=>x.id===id?{...x,name}:x)});
    setCategoryDrafts(prev=>{const next={...prev};delete next[id];return next;}); setError('');
  };
  const saveUnit = (id:string) => {
    const name = (unitDrafts[id] ?? ledger.units.find(x=>x.id===id)?.name ?? '').trim();
    if (!name) return setError('ইউনিটের নাম খালি রাখা যাবে না');
    if (ledger.units.some(x => x.id!==id && x.name.trim().toLocaleLowerCase()===name.toLocaleLowerCase())) return setError('এই নামে অন্য ইউনিট আছে');
    onSave({...ledger,units:ledger.units.map(x=>x.id===id?{...x,name}:x)});
    setUnitDrafts(prev=>{const next={...prev};delete next[id];return next;}); setError('');
  };

  return <section className="bg-white rounded-2xl p-4 space-y-5">
    <h3 className="font-black">ক্যাটাগরি ও ইউনিট ব্যবস্থাপনা</h3>
    {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
    <div className="space-y-3">
      <h4 className="font-bold">ক্যাটাগরি</h4>
      <div className="flex gap-2"><input value={categoryName} onChange={e=>setCategoryName(e.target.value)} placeholder="নতুন ক্যাটাগরির নাম" className="min-w-0 flex-1 border rounded-xl p-3"/><button type="button" onClick={addCategory} className="bg-blue-600 text-white rounded-xl px-4 font-bold">যোগ</button></div>
      {ledger.categories.map(item=><div key={item.id} className="flex items-center gap-2 border-b py-2">
        <input aria-label="ক্যাটাগরির নাম" value={categoryDrafts[item.id] ?? item.name} onChange={e=>setCategoryDrafts(prev=>({...prev,[item.id]:e.target.value}))} className="min-w-0 flex-1 border rounded-lg p-2"/>
        <button type="button" onClick={()=>saveCategory(item.id)} className="text-blue-700 text-sm font-bold">সম্পাদনা সংরক্ষণ</button>
        <button type="button" onClick={()=>onSave({...ledger,categories:ledger.categories.map(x=>x.id===item.id?{...x,active:!x.active}:x)})} className="text-sm font-bold whitespace-nowrap">{item.active?'নিষ্ক্রিয়':'সক্রিয়'}</button>
      </div>)}
    </div>
    <div className="space-y-3">
      <h4 className="font-bold">ইউনিট</h4>
      <div className="flex gap-2"><input value={unitName} onChange={e=>setUnitName(e.target.value)} placeholder="নতুন ইউনিটের নাম" className="min-w-0 flex-1 border rounded-xl p-3"/><button type="button" onClick={addUnit} className="bg-blue-600 text-white rounded-xl px-4 font-bold">যোগ</button></div>
      {ledger.units.map(item=><div key={item.id} className="flex items-center gap-2 border-b py-2">
        <input aria-label="ইউনিটের নাম" value={unitDrafts[item.id] ?? item.name} onChange={e=>setUnitDrafts(prev=>({...prev,[item.id]:e.target.value}))} className="min-w-0 flex-1 border rounded-lg p-2"/>
        <button type="button" onClick={()=>saveUnit(item.id)} className="text-blue-700 text-sm font-bold">সম্পাদনা সংরক্ষণ</button>
        <button type="button" onClick={()=>onSave({...ledger,units:ledger.units.map(x=>x.id===item.id?{...x,active:!x.active}:x)})} className="text-sm font-bold whitespace-nowrap">{item.active?'নিষ্ক্রিয়':'সক্রিয়'}</button>
      </div>)}
    </div>
    <p className="text-xs text-gray-500">নিষ্ক্রিয় ক্যাটাগরি বা ইউনিট পুরোনো পণ্যের হিসাব থেকে মুছে যাবে না; নতুন পণ্যে সেগুলো নির্বাচন করা যাবে না।</p>
  </section>;
}
