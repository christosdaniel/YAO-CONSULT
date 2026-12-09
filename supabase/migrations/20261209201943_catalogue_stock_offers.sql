-- Catalogue, stock, offers and product photos, shared by both systems.
-- Company web app: staff read everything and change stock through
-- adjust_stock (every change is logged); admin and warehouse staff manage
-- offers and photos; only admin edits prices and product details.
-- Customer website: reads a customer-safe catalogue (one price per carton,
-- in stock yes/no, offers, photos) and gets order prices from quote(), so
-- wholesale prices, the wholesale threshold and stock levels never reach it.

create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.kind = 'staff' and p.active);
$$;
create or replace function private.can_manage() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.kind = 'staff' and p.role in ('admin', 'staff') and p.active);
$$;
grant execute on function private.is_staff(), private.can_manage() to authenticated;

create table public.settings (
  id int primary key default 1 check (id = 1),
  wholesale_min int not null default 4 check (wholesale_min >= 2),
  default_threshold int not null default 80 check (default_threshold >= 0),
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1);

create table public.products (
  id text primary key,
  cat text not null,
  sub text not null default '',
  name text not null,
  pack text not null default '',
  wholesale numeric(12, 2) check (wholesale >= 0),
  retail numeric(12, 2) check (retail >= 0),
  bottle text,
  price_check text,
  photos text[] not null default '{}',
  stock int not null default 0 check (stock >= 0),
  threshold int not null default 80 check (threshold >= 0),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
comment on column public.products.photos is 'First entry is the main photo. A number = bundled photo_N.jpg, otherwise a public URL (product-photos bucket).';

create table public.offers (
  id bigint generated always as identity primary key,
  product_id text not null references public.products (id) on delete cascade,
  offer_price numeric(12, 2) not null check (offer_price > 0),
  label text not null default 'Offer',
  starts_on date not null default current_date,
  ends_on date,
  active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint offer_dates check (ends_on is null or ends_on >= starts_on)
);
create index offers_product_idx on public.offers (product_id) where active;

create table public.stock_movements (
  id bigint generated always as identity primary key,
  product_id text not null references public.products (id) on delete cascade,
  change int not null,
  stock_after int not null,
  reason text not null,
  ref text,
  user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index stock_movements_product_idx on public.stock_movements (product_id, created_at desc);
create index stock_movements_ref_idx on public.stock_movements (ref);

alter table public.settings enable row level security;
alter table public.products enable row level security;
alter table public.offers enable row level security;
alter table public.stock_movements enable row level security;

create policy "staff read settings" on public.settings for select to authenticated using ((select private.is_staff()));
create policy "admin updates settings" on public.settings for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "staff read products" on public.products for select to authenticated using ((select private.is_staff()));
create policy "admin adds products" on public.products for insert to authenticated with check ((select private.is_admin()));
create policy "admin edits products" on public.products for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "staff read offers" on public.offers for select to authenticated using ((select private.is_staff()));
create policy "managers add offers" on public.offers for insert to authenticated with check ((select private.can_manage()) and created_by = (select auth.uid()));
create policy "managers change offers" on public.offers for update to authenticated using ((select private.can_manage())) with check ((select private.can_manage()));
create policy "staff read stock movements" on public.stock_movements for select to authenticated using ((select private.is_staff()));

revoke all on public.settings, public.products, public.offers, public.stock_movements from anon, authenticated;
grant select on public.settings, public.products, public.offers, public.stock_movements to authenticated;
grant update (wholesale_min, default_threshold, updated_at) on public.settings to authenticated;
-- stock is deliberately not updatable directly: use adjust_stock
grant insert on public.products to authenticated;
grant update (cat, sub, name, pack, wholesale, retail, bottle, price_check, photos, threshold, active, updated_at, updated_by) on public.products to authenticated;
grant insert (product_id, offer_price, label, starts_on, ends_on, created_by) on public.offers to authenticated;
grant update (offer_price, label, starts_on, ends_on, active) on public.offers to authenticated;

-- the cheapest offer running today, per product
create or replace function private.current_offer(p_product text)
returns table (offer_price numeric, label text, ends_on date)
language sql stable security definer set search_path = '' as $$
  select o.offer_price, o.label, o.ends_on from public.offers o
  where o.product_id = p_product and o.active and o.starts_on <= current_date and (o.ends_on is null or o.ends_on >= current_date)
  order by o.offer_price limit 1;
$$;

-- Customer-safe catalogue for the website.
create or replace function public.get_catalogue()
returns table (id text, cat text, sub text, name text, pack text, price numeric, offer_price numeric, offer_label text, offer_ends date, in_stock boolean, photos text[])
language sql stable security definer set search_path = '' as $$
  select p.id, p.cat, p.sub, p.name, p.pack, coalesce(p.retail, p.wholesale), o.offer_price, o.label, o.ends_on, p.stock > 0, p.photos
  from public.products p left join lateral private.current_offer(p.id) o on true
  where p.active order by p.id;
$$;

-- Prices for a basket: [{"id":"P001","qty":5}, ...]. The quantity rule and
-- offers are applied here, so the website never needs the wholesale price.
create or replace function public.quote(p_items jsonb)
returns table (product_id text, qty int, unit_price numeric, subtotal numeric, available boolean)
language sql stable security definer set search_path = '' as $$
  with s as (select wholesale_min from public.settings where id = 1),
  i as (select x ->> 'id' as id, greatest(1, least(100000, (x ->> 'qty')::int)) as qty from jsonb_array_elements(coalesce(p_items, '[]')) x)
  select p.id, i.qty,
    least(case when i.qty >= s.wholesale_min then coalesce(p.wholesale, p.retail) else coalesce(p.retail, p.wholesale) end, o.offer_price),
    i.qty * least(case when i.qty >= s.wholesale_min then coalesce(p.wholesale, p.retail) else coalesce(p.retail, p.wholesale) end, o.offer_price),
    i.qty <= p.stock
  from i join public.products p on p.id = i.id and p.active cross join s
  left join lateral private.current_offer(p.id) o on true;
$$;

-- Company web app: every stock change goes through here and is logged.
create or replace function public.adjust_stock(p_product text, p_change int, p_reason text, p_ref text default null)
returns int language plpgsql security definer set search_path = '' as $$
declare cur int; nxt int;
begin
  if not private.can_manage() then raise exception 'Only admin and warehouse staff can change stock.'; end if;
  if p_change = 0 then return (select stock from public.products where id = p_product); end if;
  select stock into cur from public.products where id = p_product for update;
  if cur is null then raise exception 'Unknown product.'; end if;
  nxt := cur + p_change;
  if nxt < 0 then raise exception 'Not enough stock (% cartons left).', cur; end if;
  update public.products set stock = nxt, updated_at = now(), updated_by = auth.uid() where id = p_product;
  insert into public.stock_movements (product_id, change, stock_after, reason, ref, user_id) values (p_product, p_change, nxt, left(coalesce(p_reason, 'Adjustment'), 80), left(p_ref, 80), auth.uid());
  return nxt;
end $$;

-- Customer website: take stock for an online order (all lines or none).
create or replace function public.reserve_stock(p_items jsonb, p_ref text)
returns void language plpgsql security definer set search_path = '' as $$
declare r record; cur int;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if p_ref is null or exists (select 1 from public.stock_movements m where m.ref = p_ref) then raise exception 'Invalid order reference.'; end if;
  for r in select x ->> 'id' as id, (x ->> 'qty')::int as qty from jsonb_array_elements(p_items) x loop
    if r.qty is null or r.qty < 1 then raise exception 'Invalid quantity.'; end if;
    select stock into cur from public.products where id = r.id and active for update;
    if cur is null then raise exception 'Unknown product.'; end if;
    if r.qty > cur then raise exception 'We do not have enough % for that quantity right now. Reduce the quantity or pre-order it.', (select name from public.products where id = r.id); end if;
    update public.products set stock = cur - r.qty, updated_at = now() where id = r.id;
    insert into public.stock_movements (product_id, change, stock_after, reason, ref, user_id) values (r.id, -r.qty, cur - r.qty, 'Online order out', left(p_ref, 80), auth.uid());
  end loop;
end $$;

-- Customer website: give back the stock of the caller's own cancelled order.
create or replace function public.release_stock(p_ref text)
returns void language plpgsql security definer set search_path = '' as $$
declare r record; nxt int;
begin
  if exists (select 1 from public.stock_movements m where m.ref = p_ref and m.reason = 'Online order cancelled') then return; end if;
  for r in select m.product_id, -m.change as qty from public.stock_movements m where m.ref = p_ref and m.reason = 'Online order out' and m.user_id = auth.uid() loop
    update public.products set stock = stock + r.qty, updated_at = now() where id = r.product_id returning stock into nxt;
    insert into public.stock_movements (product_id, change, stock_after, reason, ref, user_id) values (r.product_id, r.qty, nxt, 'Online order cancelled', p_ref, auth.uid());
  end loop;
end $$;

-- Admin and warehouse staff: replace a product's photos.
create or replace function public.set_product_photos(p_product text, p_photos text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_manage() then raise exception 'Only admin and warehouse staff can change photos.'; end if;
  update public.products set photos = coalesce(p_photos, '{}'), updated_at = now(), updated_by = auth.uid() where id = p_product;
end $$;

-- Admin: load the catalogue once (skips products that already exist).
create or replace function public.admin_import_products(p_rows jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not private.is_admin() then raise exception 'Only an administrator can import products.'; end if;
  insert into public.products (id, cat, sub, name, pack, wholesale, retail, bottle, price_check, photos, stock, threshold)
  select x ->> 'id', x ->> 'cat', coalesce(x ->> 'sub', ''), x ->> 'name', coalesce(x ->> 'pack', ''), (x ->> 'w')::numeric, (x ->> 'r')::numeric,
         x ->> 'bottle', x ->> 'check', coalesce(array(select jsonb_array_elements_text(x -> 'photos')), '{}'), coalesce((x ->> 'stock')::int, 0), coalesce((x ->> 'threshold')::int, 80)
  from jsonb_array_elements(p_rows) x
  on conflict (id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.get_catalogue(), public.quote(jsonb), public.adjust_stock(text, int, text, text), public.reserve_stock(jsonb, text),
  public.release_stock(text), public.set_product_photos(text, text[]), public.admin_import_products(jsonb), private.current_offer(text) from public, anon;
grant execute on function public.get_catalogue(), public.quote(jsonb) to anon, authenticated;
grant execute on function public.adjust_stock(text, int, text, text), public.reserve_stock(jsonb, text), public.release_stock(text),
  public.set_product_photos(text, text[]), public.admin_import_products(jsonb), private.current_offer(text) to authenticated;

-- Product photos uploaded from the company web app (public to view).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-photos', 'product-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "managers upload product photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-photos' and (select private.can_manage()));
create policy "managers replace product photos" on storage.objects for update to authenticated
  using (bucket_id = 'product-photos' and (select private.can_manage()));
create policy "managers delete product photos" on storage.objects for delete to authenticated
  using (bucket_id = 'product-photos' and (select private.can_manage()));
