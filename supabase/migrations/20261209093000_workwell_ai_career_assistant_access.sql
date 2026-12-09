-- Invitation-gated Workwell AI CV and job-matching assistant.
create table if not exists public.workwell_ai_promo_codes (
 id uuid primary key default gen_random_uuid(), code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
 label text not null default 'Workwell AI invitation', is_active boolean not null default true,
 max_redemptions integer not null default 25 check (max_redemptions > 0),
 redemption_count integer not null default 0 check (redemption_count >= 0), expires_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.workwell_ai_access_grants (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 promo_code_id uuid not null references public.workwell_ai_promo_codes(id), is_active boolean not null default true, granted_at timestamptz not null default now()
);
create table if not exists public.workwell_ai_career_profiles (
 user_id uuid primary key references public.profiles(id) on delete cascade, profile jsonb not null, master_cv jsonb, updated_at timestamptz not null default now()
);
create table if not exists public.workwell_ai_match_sessions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
 matches jsonb not null, created_at timestamptz not null default now(), expires_at timestamptz not null default (now() + interval '7 days')
);
create index if not exists workwell_ai_match_sessions_user_idx on public.workwell_ai_match_sessions(user_id,created_at desc);
alter table public.applications add column if not exists cv_content jsonb, add column if not exists ai_match_score integer check (ai_match_score is null or ai_match_score between 0 and 100), add column if not exists ai_match_reason text, add column if not exists application_source text not null default 'direct' check (application_source in ('direct','workwell_ai'));
alter table public.workwell_ai_promo_codes enable row level security;
alter table public.workwell_ai_access_grants enable row level security;
alter table public.workwell_ai_career_profiles enable row level security;
alter table public.workwell_ai_match_sessions enable row level security;
revoke all on public.workwell_ai_promo_codes,public.workwell_ai_access_grants,public.workwell_ai_career_profiles,public.workwell_ai_match_sessions from public,anon,authenticated;
grant all on public.workwell_ai_promo_codes,public.workwell_ai_access_grants,public.workwell_ai_career_profiles,public.workwell_ai_match_sessions to service_role;
create or replace function public.redeem_workwell_ai_promo(p_user_id uuid,p_code_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_promo_id uuid;
begin
 if coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role' then raise exception 'Not allowed'; end if;
 if p_user_id is null or p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then return false; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
 if exists(select 1 from public.workwell_ai_access_grants g where g.user_id=p_user_id and g.is_active=true) then return true; end if;
 if not exists(select 1 from public.profiles p where p.id=p_user_id and p.role='job_seeker') then return false; end if;
 select c.id into v_promo_id from public.workwell_ai_promo_codes c where c.code_hash=p_code_hash and c.is_active=true and (c.expires_at is null or c.expires_at>pg_catalog.now()) and (c.max_redemptions is null or c.redemption_count<c.max_redemptions) for update;
 if v_promo_id is null then return false; end if;
 update public.workwell_ai_promo_codes set redemption_count=redemption_count+1 where id=v_promo_id;
 insert into public.workwell_ai_access_grants(user_id,promo_code_id,is_active) values(p_user_id,v_promo_id,true) on conflict(user_id) do update set promo_code_id=excluded.promo_code_id,is_active=true,granted_at=pg_catalog.now();
 return true;
end; $$;
revoke all on function public.redeem_workwell_ai_promo(uuid,text) from public,anon,authenticated;
grant execute on function public.redeem_workwell_ai_promo(uuid,text) to service_role;
create or replace function public.workwell_ai_admin_has_access(p_user_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select g.is_active from public.workwell_ai_access_grants g where g.user_id=p_user_id),false) and coalesce((select p.role='job_seeker' from public.profiles p where p.id=p_user_id),false);
$$;
revoke all on function public.workwell_ai_admin_has_access(uuid) from public,anon,authenticated;
grant execute on function public.workwell_ai_admin_has_access(uuid) to service_role;
insert into public.workwell_ai_promo_codes(code_hash,label,max_redemptions) values('0f2fc247188b69aa5ac274c226b92861f7d183ae06b47c8c037b2773ca8f778e','Workwell AI founding access',25) on conflict(code_hash) do nothing;
