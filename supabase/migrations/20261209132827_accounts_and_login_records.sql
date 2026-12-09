-- Accounts for both systems and an append-only record of every sign-in.
create schema if not exists private;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  kind text not null check (kind in ('customer', 'staff')),
  role text check (role in ('admin', 'staff', 'driver')),
  email text not null,
  name text not null default '',
  business text not null default '',
  phone text not null default '',
  address text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint staff_have_role check ((kind = 'staff') = (role is not null))
);
comment on table public.profiles is 'One row per account. kind=customer: website; kind=staff: company web app.';

create table public.login_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  email text not null,
  app text not null check (app in ('website', 'company')),
  event text not null check (event in ('sign_in', 'sign_out', 'failed', 'password_changed')),
  user_agent text,
  created_at timestamptz not null default now()
);
comment on table public.login_events is 'Audit log of sign-ins, sign-outs, failed attempts and password changes for both systems.';
create index login_events_user_idx on public.login_events (user_id, created_at desc);
create index login_events_app_idx on public.login_events (app, created_at desc);

-- helpers (private schema is not exposed through the API)
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.kind = 'staff' and p.role = 'admin' and p.active);
$$;
create or replace function private.my_kind() returns text
language sql stable security definer set search_path = '' as $$
  select p.kind from public.profiles p where p.id = auth.uid() and p.active;
$$;
grant usage on schema private to authenticated;
grant execute on function private.is_admin(), private.my_kind() to authenticated;

-- new auth user -> profile. Staff kind/role only ever come from app metadata,
-- which clients cannot set, so a website sign-up is always a customer.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k text := coalesce(new.raw_app_meta_data ->> 'kind', 'customer');
begin
  insert into public.profiles (id, kind, role, email, name, business, phone, address)
  values (new.id, k, case when k = 'staff' then new.raw_app_meta_data ->> 'role' end, new.email,
          coalesce(new.raw_user_meta_data ->> 'name', ''), coalesce(new.raw_user_meta_data ->> 'business', ''),
          coalesce(new.raw_user_meta_data ->> 'phone', ''), coalesce(new.raw_user_meta_data ->> 'address', ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();

-- users may edit their own contact details, never their kind, role, email or active flag
create or replace function private.guard_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() and (new.kind is distinct from old.kind or new.role is distinct from old.role
     or new.email is distinct from old.email or new.active is distinct from old.active) then
    raise exception 'Not allowed to change account type, role, email or status';
  end if;
  return new;
end $$;
create trigger guard_profile before update on public.profiles for each row execute function private.guard_profile();

alter table public.profiles enable row level security;
alter table public.login_events enable row level security;

create policy "read own profile, admin reads all" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
create policy "update own profile, admin updates all" on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));

-- a user can only log events for themself, and only for the system that matches the account type
create policy "log own events" on public.login_events for insert to authenticated
  with check (user_id = (select auth.uid()) and event <> 'failed'
              and ((app = 'website' and (select private.my_kind()) = 'customer') or (app = 'company' and (select private.my_kind()) = 'staff')));
create policy "read own events, admin reads all" on public.login_events for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

revoke all on public.profiles, public.login_events from anon;
grant select, update on public.profiles to authenticated;
grant select, insert on public.login_events to authenticated;

-- failed attempts are logged by the server, as the person is not signed in
create or replace function public.log_failed_login(p_email text, p_app text, p_user_agent text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_app not in ('website', 'company') then return; end if;
  insert into public.login_events (user_id, email, app, event, user_agent)
  values ((select p.id from public.profiles p where p.email = lower(trim(p_email)) limit 1),
          left(lower(trim(p_email)), 254), p_app, 'failed', left(p_user_agent, 300));
end $$;
revoke all on function public.log_failed_login(text, text, text) from public;
grant execute on function public.log_failed_login(text, text, text) to anon, authenticated;

-- create an auth user directly (used by the admin and the demo seed)
create or replace function private.create_auth_user(p_email text, p_password text, p_kind text, p_role text, p_meta jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := gen_random_uuid(); e text := lower(trim(p_email));
begin
  if exists (select 1 from auth.users u where u.email = e) then raise exception 'An account with this email already exists.'; end if;
  if length(p_password) < 8 then raise exception 'Use at least 8 characters for the password.'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', e,
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'kind', p_kind) || case when p_role is null then '{}'::jsonb else jsonb_build_object('role', p_role) end,
    coalesce(p_meta, '{}'::jsonb), now(), now(), '', '', '', '', '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', e, 'email_verified', true), 'email', now(), now(), now());
  return uid;
end $$;

-- admin only: create a staff, driver or admin account
create or replace function public.admin_create_staff(p_email text, p_password text, p_name text, p_role text, p_phone text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only an administrator can create staff accounts.'; end if;
  if p_role not in ('admin', 'staff', 'driver') then raise exception 'Unknown role.'; end if;
  return private.create_auth_user(p_email, p_password, 'staff', p_role, jsonb_build_object('name', p_name, 'phone', p_phone));
end $$;

-- admin only: set a temporary password for a staff account
create or replace function public.admin_set_password(p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only an administrator can reset passwords.'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_user and p.kind = 'staff') then raise exception 'Customers reset their own password by email.'; end if;
  if length(p_password) < 8 then raise exception 'Use at least 8 characters.'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
end $$;

revoke all on function public.admin_create_staff(text, text, text, text, text), public.admin_set_password(uuid, text) from public, anon;
grant execute on function public.admin_create_staff(text, text, text, text, text), public.admin_set_password(uuid, text) to authenticated;
