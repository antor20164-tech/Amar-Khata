import { createClient, type SupabaseClient } from '@supabase/supabase-js';
let client: SupabaseClient | null = null;
export function isCloudConfigured(): boolean { return Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY); }
export function getSupabase(): SupabaseClient {
 if (!isCloudConfigured()) throw new Error('CLOUD_NOT_CONFIGURED');
 if (!client) client=createClient(import.meta.env.VITE_SUPABASE_URL as string,import.meta.env.VITE_SUPABASE_ANON_KEY as string,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true},global:{headers:{'X-Client-Info':'amar-khata-web'}}});
 return client;
}
export type CloudSnapshot={revision:number;payload:Record<string,unknown>;updatedAt:string|null};
export type CloudSaveResult={status:'saved'|'conflict';snapshot:CloudSnapshot};
export async function loadMyCloudState():Promise<CloudSnapshot|null>{
 const {data:userData,error:userError}=await getSupabase().auth.getUser(); if(userError||!userData.user)throw new Error('AUTH_REQUIRED');
 const {data,error}=await getSupabase().from('user_cloud_state').select('revision,payload,updated_at').eq('user_id',userData.user.id).maybeSingle(); if(error)throw error;
 return data?{revision:Number(data.revision),payload:data.payload as Record<string,unknown>,updatedAt:data.updated_at}:null;
}
export async function saveMyCloudState(expectedRevision:number,payload:Record<string,unknown>):Promise<CloudSaveResult>{
 const {data,error}=await getSupabase().rpc('save_my_cloud_state',{expected_revision:expectedRevision,new_payload:payload}); if(error)throw error;
 const row=data as {status:'saved'|'conflict';revision:number;payload:Record<string,unknown>;updated_at:string};
 if(!row||!['saved','conflict'].includes(row.status)||!Number.isSafeInteger(Number(row.revision)))throw new Error('INVALID_CLOUD_RESPONSE');
 return {status:row.status,snapshot:{revision:Number(row.revision),payload:row.payload,updatedAt:row.updated_at}};
}
