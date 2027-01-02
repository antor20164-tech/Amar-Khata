create table if not exists public.user_cloud_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 0 check (revision >= 0),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.user_cloud_state enable row level security;
alter table public.user_cloud_state force row level security;
drop policy if exists "Users can read only their cloud state" on public.user_cloud_state;
create policy "Users can read only their cloud state" on public.user_cloud_state for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users can insert only their cloud state" on public.user_cloud_state;
create policy "Users can insert only their cloud state" on public.user_cloud_state for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users can update only their cloud state" on public.user_cloud_state;
create policy "Users can update only their cloud state" on public.user_cloud_state for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.user_cloud_state from anon;
revoke all on public.user_cloud_state from authenticated;
grant select, insert, update on public.user_cloud_state to authenticated;
create or replace function public.save_my_cloud_state(expected_revision bigint, new_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid := auth.uid(); v_row public.user_cloud_state%rowtype;
begin
 if v_user_id is null then raise exception 'authentication required' using errcode = '28000'; end if;
 if new_payload is null or jsonb_typeof(new_payload) <> 'object' or new_payload->>'schemaVersion' is distinct from '1' or jsonb_typeof(new_payload->'records') is distinct from 'object' or exists (select 1 from jsonb_object_keys(new_payload->'records') as keys(key) where keys.key not in ('khata_customers','khata_transactions','khata_profile','khata_db_version','amar_khata_shop_ledger_v1')) or exists (select 1 from jsonb_each(new_payload->'records') as e where jsonb_typeof(e.value) not in ('string','null') or (jsonb_typeof(e.value)='string' and length(e.value #>> '{}') > 4000000)) or pg_column_size(new_payload) > 5000000 then raise exception 'invalid or oversized payload' using errcode = '22023'; end if;
 insert into public.user_cloud_state(user_id,revision,payload,updated_at) values(v_user_id,0,'{}'::jsonb,now()) on conflict(user_id) do nothing;
 select * into v_row from public.user_cloud_state where user_id=v_user_id for update;
 if v_row.revision <> expected_revision then
  return jsonb_build_object('status','conflict','revision',v_row.revision,'payload',v_row.payload,'updated_at',v_row.updated_at);
 end if;
 update public.user_cloud_state set payload=new_payload,revision=revision+1,updated_at=now() where user_id=v_user_id returning * into v_row;
 return jsonb_build_object('status','saved','revision',v_row.revision,'payload',v_row.payload,'updated_at',v_row.updated_at);
end; $$;
revoke all on function public.save_my_cloud_state(bigint,jsonb) from public;
revoke all on function public.save_my_cloud_state(bigint,jsonb) from anon;
grant execute on function public.save_my_cloud_state(bigint,jsonb) to authenticated;
