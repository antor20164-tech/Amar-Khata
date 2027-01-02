import React,{useCallback,useEffect,useRef,useState} from 'react';
import {getSupabase,isCloudConfigured,loadMyCloudState,saveMyCloudState} from './supabaseClient';
import {payloadHasData,readLocalCloudPayload,validateCloudPayload,cloudPayloadFingerprint,type CloudPayload} from './cloudSync';
type Choice={cloud:any;local:CloudPayload;reason:'initial'|'concurrent'};
const encode=(v:unknown)=>cloudPayloadFingerprint(v);
function applyPayload(p:CloudPayload){
 const keys=Object.keys(p.records),before=new Map(keys.map(k=>[k,localStorage.getItem(k)]));
 try{for(const [k,v] of Object.entries(p.records)){if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,v);}}
 catch(error){for(const k of keys){try{const old=before.get(k);if(old===null)localStorage.removeItem(k);else if(old!==undefined)localStorage.setItem(k,old);}catch(rollbackError){console.error('Cloud restore rollback failed',k,rollbackError);}}throw error;}
 window.dispatchEvent(new Event('amar-khata-cloud-updated'));
}
export default function CloudAuthGate({children}:{children:React.ReactNode}){
 const configured=isCloudConfigured(),[session,setSession]=useState<any>(null),[checking,setChecking]=useState(configured),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[signup,setSignup]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[ready,setReady]=useState(!configured),[revision,setRevision]=useState(0),[lastSynced,setLastSynced]=useState<string|null>(null),[choice,setChoice]=useState<Choice|null>(null);
 const baseline=useRef(''),revisionRef=useRef(0),pollLock=useRef(false),bootstrapped=useRef(false);
 const adopt=useCallback((payload:unknown)=>{const p=validateCloudPayload(payload);applyPayload(p);baseline.current=encode(p);},[]);
 const bootstrap=useCallback(async()=>{
  setBusy(true);setError('');
  try{
   const cloud=await loadMyCloudState(),local=readLocalCloudPayload(localStorage);
   if(!cloud){const saved=await saveMyCloudState(0,local as any);if(saved.status==='conflict'){setChoice({cloud:saved.snapshot,local,reason:'initial'});return;}revisionRef.current=saved.snapshot.revision;setRevision(saved.snapshot.revision);setLastSynced(saved.snapshot.updatedAt);baseline.current=encode(local);setReady(true);return;}
   const remote=validateCloudPayload(cloud.payload),lh=payloadHasData(local),rh=payloadHasData(remote);
   if(lh&&rh&&encode(local)!==encode(remote)){setChoice({cloud,local,reason:'initial'});return;}
   if(rh&&!lh)adopt(remote);
   else if(lh&&!rh){const saved=await saveMyCloudState(cloud.revision,local as any);if(saved.status==='conflict'){setChoice({cloud:saved.snapshot,local,reason:'initial'});return;}revisionRef.current=saved.snapshot.revision;setRevision(saved.snapshot.revision);setLastSynced(saved.snapshot.updatedAt);baseline.current=encode(local);setReady(true);return;}
   revisionRef.current=cloud.revision;setRevision(cloud.revision);setLastSynced(cloud.updatedAt);baseline.current=encode(rh?remote:local);setReady(true);
  }catch(e){setError(e instanceof Error?e.message:'ক্লাউড সংযোগ ব্যর্থ');}finally{setBusy(false);}
 },[adopt]);
 useEffect(()=>{if(!configured)return;const supabase=getSupabase();supabase.auth.getSession().then(({data,error})=>{if(error)setError(error.message);setSession(data.session);setChecking(false);});const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,s)=>{setSession(s);setReady(false);setChoice(null);});return()=>subscription.unsubscribe();},[configured]);
 useEffect(()=>{bootstrapped.current=false;},[session]);
 useEffect(()=>{if(session&&!ready&&!choice&&!busy&&!bootstrapped.current){bootstrapped.current=true;void bootstrap();}},[session,ready,choice,busy,bootstrap]);
 useEffect(()=>{
  if(!session||!ready||choice)return;let stopped=false;
  const tick=async()=>{if(pollLock.current||document.visibilityState==='hidden')return;pollLock.current=true;try{
   const local=readLocalCloudPayload(localStorage),localText=encode(local);
   if(localText!==baseline.current){const saved=await saveMyCloudState(revisionRef.current,local as any);if(stopped)return;if(saved.status==='conflict'){setChoice({cloud:saved.snapshot,local,reason:'concurrent'});return;}revisionRef.current=saved.snapshot.revision;setRevision(saved.snapshot.revision);setLastSynced(saved.snapshot.updatedAt);baseline.current=localText;return;}
   const remote=await loadMyCloudState();if(stopped||!remote||remote.revision===revisionRef.current)return;adopt(remote.payload);revisionRef.current=remote.revision;setRevision(remote.revision);setLastSynced(remote.updatedAt);
  }catch(e){if(!stopped)setError(e instanceof Error?e.message:'সিঙ্ক ব্যর্থ');}finally{pollLock.current=false;}};
  const id=window.setInterval(()=>void tick(),5000);return()=>{stopped=true;window.clearInterval(id);};
 },[session,ready,choice,adopt]);
 const downloadBackup=()=>{
  const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),deviceSnapshot:readLocalCloudPayload(localStorage),cloudSnapshot:choice?{revision:choice.cloud.revision,payload:choice.cloud.payload,updatedAt:choice.cloud.updatedAt}:null},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download='amar-khata-cloud-conflict-backup-'+new Date().toISOString().slice(0,10)+'.json';
  document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);
 };
 const chooseLocal=async()=>{if(!choice)return;setBusy(true);setError('');try{const r=await saveMyCloudState(choice.cloud.revision,choice.local as any);if(r.status==='conflict'){setChoice({cloud:r.snapshot,local:readLocalCloudPayload(localStorage),reason:'concurrent'});return;}revisionRef.current=r.snapshot.revision;setRevision(r.snapshot.revision);setLastSynced(r.snapshot.updatedAt);baseline.current=encode(choice.local);setChoice(null);setReady(true);}catch(e){setError(e instanceof Error?e.message:'ক্লাউডে সংরক্ষণ ব্যর্থ');}finally{setBusy(false);}};
 const chooseCloud=()=>{if(!choice)return;adopt(choice.cloud.payload);revisionRef.current=choice.cloud.revision;setRevision(choice.cloud.revision);setLastSynced(choice.cloud.updatedAt);setChoice(null);setReady(true);};
 const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError('');setNotice('');try{if(signup){const {data,error}=await getSupabase().auth.signUp({email:email.trim(),password});if(error)throw error;if(!data.session)setNotice('ইমেইলে যাচাইকরণ লিংক পাঠানো হয়েছে।');}else{const {error}=await getSupabase().auth.signInWithPassword({email:email.trim(),password});if(error)throw error;}}catch(e){setError(e instanceof Error?e.message:'লগইন করা যায়নি');}finally{setBusy(false);}};
 const logout=async()=>{setBusy(true);try{await getSupabase().auth.signOut();setSession(null);setReady(false);setChoice(null);}catch(e){setError(e instanceof Error?e.message:'লগআউট ব্যর্থ');}finally{setBusy(false);}};
 if(!configured)return <>{children}<div className="fixed bottom-3 right-3 z-[250] max-w-xs rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs text-amber-900 shadow-lg">ক্লাউড সিঙ্ক বন্ধ — Supabase project ও hosting environment variables সেট করা হয়নি।</div></>;
 if(checking)return <div className="min-h-screen grid place-items-center">নিরাপদ লগইন যাচাই হচ্ছে…</div>;
 if(!session)return <div className="min-h-screen bg-slate-100 grid place-items-center p-4"><form onSubmit={submit} className="w-full max-w-sm bg-white rounded-3xl shadow-xl p-7 space-y-4"><div className="text-center text-3xl font-black text-blue-700">আমার খাতা</div><p className="text-center text-sm text-gray-500">নিরাপদ ক্লাউড অ্যাকাউন্ট</p><label className="block text-sm font-semibold">ইমেইল<input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-1 w-full border rounded-xl p-3"/></label><label className="block text-sm font-semibold">পাসওয়ার্ড<input type="password" required minLength={8} autoComplete={signup?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} className="mt-1 w-full border rounded-xl p-3"/></label>{error&&<p role="alert" className="text-sm text-red-600 break-words">{error}</p>}{notice&&<p className="text-sm text-green-700">{notice}</p>}<button disabled={busy} className="w-full rounded-xl bg-blue-700 text-white p-3 font-bold">{busy?'অপেক্ষা করুন…':signup?'নতুন অ্যাকাউন্ট তৈরি':'নিরাপদে লগইন'}</button><button type="button" onClick={()=>{setSignup(v=>!v);setError('');setNotice('');}} className="w-full text-sm text-blue-700">{signup?'লগইন করুন':'নতুন অ্যাকাউন্ট তৈরি করুন'}</button><p className="text-xs text-gray-400 text-center">পাসওয়ার্ড অ্যাপের ডেটাবেসে রাখা হয় না; Supabase Auth তা পরিচালনা করে।</p></form></div>;
 if(!ready||choice)return <div className="min-h-screen bg-slate-100 grid place-items-center p-4"><section className="w-full max-w-lg bg-white rounded-3xl shadow-xl p-6 space-y-4"><h2 className="text-xl font-black">ক্লাউড ডেটা সমন্বয়</h2>{busy&&!choice&&<p>প্রথমবারের ডেটা যাচাই ও সিঙ্ক হচ্ছে…</p>}{choice&&<><p className="text-sm text-gray-700">{choice.reason==='initial'?'এই ডিভাইস ও ক্লাউড—দুই জায়গাতেই আলাদা ডেটা পাওয়া গেছে।':'অন্য ডিভাইসে ডেটা পরিবর্তন হয়েছে। কোনো তথ্য নিজে থেকে মুছে ফেলা হবে না।'} কোন সংস্করণটি রাখবেন?</p><button onClick={downloadBackup} className="w-full border border-blue-300 text-blue-700 rounded-xl p-3 font-bold">সিদ্ধান্তের আগে এই ডিভাইসের ব্যাকআপ ডাউনলোড</button><div className="rounded-xl bg-blue-50 p-3 text-sm">এই ডিভাইস: {payloadHasData(choice.local)?'ডেটা আছে':'খালি'}<br/>ক্লাউড সংস্করণ: {payloadHasData(validateCloudPayload(choice.cloud.payload))?'ডেটা আছে':'খালি'}<br/>Revision: {choice.cloud.revision}</div><button disabled={busy} onClick={()=>void chooseLocal()} className="w-full bg-blue-700 text-white rounded-xl p-3 font-bold">এই ডিভাইসের ডেটা রাখুন</button><button disabled={busy} onClick={chooseCloud} className="w-full bg-emerald-700 text-white rounded-xl p-3 font-bold">ক্লাউডের ডেটা এই ডিভাইসে আনুন</button></>}{error&&<p role="alert" className="text-sm text-red-600">{error}</p>}{error&&!choice&&<button onClick={()=>{bootstrapped.current=false;setError('');void bootstrap();}} className="w-full bg-blue-700 text-white rounded-xl p-3">আবার চেষ্টা করুন</button>}<button onClick={()=>void logout()} className="text-sm text-gray-500">লগআউট</button></section></div>;
 return <>{children}<div className="fixed bottom-3 right-3 z-[250] flex items-center gap-2 rounded-full bg-white border shadow-lg px-3 py-2 text-xs"><span className="h-2 w-2 rounded-full bg-green-500"/><span>ক্লাউড সিঙ্ক · v{revision}{lastSynced?' · '+new Date(lastSynced).toLocaleTimeString('bn-BD'):''}</span><button onClick={()=>void logout()} className="ml-1 text-blue-700 font-bold">লগআউট</button></div>{error&&<div className="fixed bottom-14 right-3 z-[250] max-w-xs bg-red-50 border border-red-200 text-red-700 rounded-xl p-2 text-xs">{error}</div>}</>;
}
