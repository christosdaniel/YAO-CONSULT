-- Orders, deliveries, drivers, trucks and pre-orders, shared by both systems,
-- and selling by the bottle as well as by the carton.
--
-- Stock is now counted in bottles (or cans). products.per_carton says how
-- many bottles a carton holds; while it is unknown (null) the product is
-- sold by the carton only and its stock is counted in cartons.
-- Bottle price: products.bottle_price when staff set one, otherwise the
-- carton price divided by per_carton. Bottles count toward the wholesale
-- rule (wholesale_min cartons' worth of bottles).
--
-- Every change to an order or delivery goes through a function below that
-- checks who is calling. Customers see their own orders, drivers see the
-- deliveries given to them, admin and warehouse staff see everything.

-- ---------- products: bottles ----------
alter table public.products add column per_carton int check (per_carton between 1 and 1000);
alter table public.products add column bottle_price numeric(12, 2) check (bottle_price >= 0);
comment on column public.products.per_carton is 'Bottles (or cans) per carton. Null = not known yet: sold by the carton only, stock counted in cartons.';
comment on column public.products.stock is 'Bottles in stock (cartons while per_carton is null).';
comment on column public.products.threshold is 'Low-stock level in cartons.';

update public.products set per_carton = nullif((regexp_match(pack, '^\s*(\d+)\s*[*xX×]'))[1]::int, 0)
  where pack ~ '^\s*\d+\s*[*xX×]' and (regexp_match(pack, '^\s*(\d+)'))[1]::int between 1 and 1000;
update public.products set bottle_price = replace(trim(bottle), ',', '')::numeric
  where per_carton is not null and bottle ~ '^\s*[0-9][0-9,]*(\.[0-9]+)?\s*$';
update public.products set stock = stock * per_carton where per_carton is not null;

-- Admin and warehouse staff edit prices (carton and bottle).
drop policy "admin edits products" on public.products;
create policy "managers edit products" on public.products for update to authenticated using ((select private.can_manage())) with check ((select private.can_manage()));
grant update (bottle_price) on public.products to authenticated;

-- Price of one carton or one bottle. p_units = all bottles of this product in the basket.
create or replace function private.price_for(p_product text, p_per text, p_units int)
returns numeric language plpgsql stable security definer set search_path = '' as $$
declare p public.products; n int; off numeric; wmin int; whole boolean; carton numeric; b numeric;
begin
  select * into p from public.products where id = p_product;
  if p.id is null then return null; end if;
  n := coalesce(p.per_carton, 1);
  select wholesale_min into wmin from public.settings where id = 1;
  select o.offer_price into off from private.current_offer(p.id) o;
  whole := p_units >= wmin * n;
  carton := case when whole then coalesce(p.wholesale, p.retail) else coalesce(p.retail, p.wholesale) end;
  if carton is null then return null; end if;
  carton := least(carton, off);
  if p_per = 'carton' then return carton; end if;
  if p.per_carton is null then return null; end if;
  b := coalesce(p.bottle_price, round(coalesce(p.retail, p.wholesale) / n, 2));
  if whole and p.wholesale is not null then b := least(b, round(p.wholesale / n, 2)); end if;
  if off is not null then b := least(b, round(off / n, 2)); end if;
  return b;
end $$;

-- Customer-safe catalogue: carton and bottle price, offer, in stock yes/no.
drop function public.get_catalogue();
create function public.get_catalogue()
returns table (id text, cat text, sub text, name text, pack text, per_carton int, price numeric, bottle_price numeric,
               offer_price numeric, offer_bottle_price numeric, offer_label text, offer_ends date, in_stock boolean, photos text[])
language sql stable security definer set search_path = '' as $$
  select p.id, p.cat, p.sub, p.name, p.pack, p.per_carton, coalesce(p.retail, p.wholesale),
         case when p.per_carton is not null and coalesce(p.retail, p.wholesale) is not null then coalesce(p.bottle_price, round(coalesce(p.retail, p.wholesale) / p.per_carton, 2)) end,
         o.offer_price, case when p.per_carton is not null then round(o.offer_price / p.per_carton, 2) end,
         o.label, o.ends_on, p.stock > 0, p.photos
  from public.products p left join lateral private.current_offer(p.id) o on true
  where p.active order by p.id;
$$;

-- Prices for a basket: [{"id":"P001","qty":5,"per":"carton"}, {"id":"P001","qty":3,"per":"bottle"}]
drop function public.quote(jsonb);
create function public.quote(p_items jsonb)
returns table (product_id text, per text, qty int, unit_price numeric, subtotal numeric, available boolean)
language sql stable security definer set search_path = '' as $$
  with i as (
    select x ->> 'id' as id, case when x ->> 'per' = 'bottle' then 'bottle' else 'carton' end as per,
           greatest(1, least(100000, coalesce((x ->> 'qty')::int, 1))) as qty, ord
    from jsonb_array_elements(coalesce(p_items, '[]')) with ordinality as t(x, ord)),
  u as (select i.*, p.per_carton, p.stock, i.qty * case when i.per = 'carton' then coalesce(p.per_carton, 1) else 1 end as units
        from i join public.products p on p.id = i.id and p.active),
  t as (select id, sum(units)::int as total from u group by id)
  select u.id, u.per, u.qty, private.price_for(u.id, u.per, t.total), u.qty * private.price_for(u.id, u.per, t.total),
         t.total <= u.stock and (u.per = 'carton' or u.per_carton is not null)
  from u join t on t.id = u.id order by u.ord;
$$;

-- Staff set how many bottles a carton holds (e.g. 24 cans). Stock bottles stay the same;
-- stock that was counted in cartons is turned into bottles.
create or replace function public.set_per_carton(p_product text, p_per_carton int)
returns int language plpgsql security definer set search_path = '' as $$
declare old_n int; cur int; nxt int;
begin
  if not private.can_manage() then raise exception 'Only admin and warehouse staff can change this.'; end if;
  if p_per_carton is not null and (p_per_carton < 1 or p_per_carton > 1000) then raise exception 'Enter between 1 and 1000 bottles per carton.'; end if;
  select per_carton, stock into old_n, cur from public.products where id = p_product for update;
  if cur is null then raise exception 'Unknown product.'; end if;
  if old_n is not distinct from p_per_carton then return cur; end if;
  nxt := case when old_n is null then cur * p_per_carton when p_per_carton is null then cur / old_n else cur end;
  update public.products set per_carton = p_per_carton, stock = nxt, updated_at = now(), updated_by = auth.uid() where id = p_product;
  insert into public.stock_movements (product_id, change, stock_after, reason, ref, user_id)
  values (p_product, nxt - cur, nxt, case when p_per_carton is null then 'Bottles per carton cleared' else 'Bottles per carton set to ' || p_per_carton end, null, auth.uid());
  return nxt;
end $$;

-- ---------- settings: warehouse location ----------
alter table public.settings add column warehouse_address text not null default 'Main Warehouse, Tantra Hills, Accra';
alter table public.settings add column warehouse_lat double precision check (warehouse_lat between -90 and 90);
alter table public.settings add column warehouse_lng double precision check (warehouse_lng between -180 and 180);
grant update (warehouse_address, warehouse_lat, warehouse_lng) on public.settings to authenticated;

-- ---------- customers: saved delivery location ----------
alter table public.profiles add column landmark text not null default '';
alter table public.profiles add column lat double precision check (lat between -90 and 90);
alter table public.profiles add column lng double precision check (lng between -180 and 180);

-- ---------- trucks and drivers ----------
create table public.vehicles (
  id text primary key,
  plate text not null unique,
  type text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.vehicles (id, plate, type) values
  ('V01', 'GT 4521-24', 'Isuzu NPR truck'), ('V02', 'GT 7810-23', 'Isuzu NPR truck'), ('V03', 'GR 2290-22', 'Tata 709 truck'),
  ('V04', 'GR 6612-24', 'Tata 709 truck'), ('V05', 'GW 1188-23', 'Mitsubishi Canter'), ('V06', 'GW 3045-25', 'Mitsubishi Canter'),
  ('V07', 'GT 9902-22', 'Hyundai HD72 truck'), ('V08', 'GN 5521-24', 'Hyundai HD72 truck'), ('V09', 'GR 7734-23', 'Kia K2700 pickup'),
  ('V10', 'GT 1450-25', 'Kia K2700 pickup'), ('V11', 'GW 8820-24', 'Toyota Hilux pickup'), ('V12', 'GN 3318-22', 'Toyota Hilux pickup'),
  ('V13', 'GR 9001-25', 'Isuzu FVR truck'), ('V14', 'GT 6677-23', 'Isuzu FVR truck'), ('V15', 'GW 2201-24', 'Nissan Cabstar');

create table public.drivers (
  id uuid primary key references public.profiles (id) on delete cascade,
  vehicle_id text references public.vehicles (id) on delete set null,
  photo_url text,
  online boolean not null default false,
  last_seen timestamptz,
  updated_at timestamptz not null default now()
);
comment on column public.drivers.vehicle_id is 'Usual truck. Staff can pick another one for a delivery.';
comment on column public.drivers.online is 'True while the driver is signed in to the company web app.';
insert into public.drivers (id, vehicle_id) select id, 'V01' from public.profiles where role = 'driver' on conflict do nothing;

create or replace function private.ensure_driver() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'driver' then insert into public.drivers (id) values (new.id) on conflict do nothing; end if;
  return new;
end $$;
create trigger ensure_driver after insert or update of role on public.profiles for each row execute function private.ensure_driver();

-- ---------- orders ----------
create sequence public.order_no start 1845;
create sequence public.preorder_no start 305;

create table public.orders (
  id text primary key default 'YC-' || nextval('public.order_no'),
  customer_id uuid references public.profiles (id) on delete set null,
  customer_name text not null default '',
  phone text not null default '',
  source text not null check (source in ('Online', 'Phone', 'Walk-in', 'WhatsApp', 'Pre-order')),
  created_by uuid references auth.users (id) on delete set null,
  lines jsonb not null,
  total numeric(14, 2) not null default 0,
  order_type text not null default 'Retail',
  fulfilment text not null check (fulfilment in ('Pickup', 'Delivery')),
  address text,
  landmark text,
  lat double precision,
  lng double precision,
  payment_method text not null,
  payment_status text not null,
  payment_cleared_at timestamptz,
  payment_confirmed_by uuid references auth.users (id) on delete set null,
  status text not null check (status in ('Awaiting payment', 'Received', 'Confirmed', 'Preparing', 'Ready for pickup', 'Driver assigned', 'Out for delivery', 'Delivered', 'Collected', 'Cancelled')),
  notes text not null default '',
  from_preorder text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_created_idx on public.orders (created_at desc);

create table public.deliveries (
  id bigint generated always as identity primary key,
  order_id text not null references public.orders (id) on delete cascade,
  driver_id uuid not null references public.profiles (id),
  vehicle_id text references public.vehicles (id) on delete set null,
  status text not null default 'Assigned' check (status in ('Assigned', 'Accepted', 'Declined', 'On the way', 'Delivered', 'Cancelled')),
  assigned_by uuid references auth.users (id) on delete set null,
  assigned_at timestamptz not null default now(),
  responded_at timestamptz,
  decline_reason text,
  started_at timestamptz,
  delivered_at timestamptz,
  delivered_lat double precision,
  delivered_lng double precision,
  delivered_note text,
  received_by text
);
create unique index deliveries_one_active on public.deliveries (order_id) where status in ('Assigned', 'Accepted', 'On the way');
create index deliveries_driver_idx on public.deliveries (driver_id, assigned_at desc);

create table public.preorders (
  id text primary key default 'PO-' || nextval('public.preorder_no'),
  customer_id uuid references public.profiles (id) on delete set null,
  customer_name text not null default '',
  phone text not null default '',
  product_id text not null references public.products (id),
  qty int not null check (qty between 1 and 100000),
  per text not null default 'carton' check (per in ('carton', 'bottle')),
  status text not null default 'Pending' check (status in ('Pending', 'Fulfilled', 'Cancelled')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  fulfilled_at timestamptz,
  order_id text references public.orders (id) on delete set null
);

create table public.notifications (
  id bigint generated always as identity primary key,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  text text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_customer_idx on public.notifications (customer_id, created_at desc);

-- helpers that skip row-level security (used inside policies)
create or replace function private.owns_order(p_order text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.orders o where o.id = p_order and o.customer_id = auth.uid());
$$;
create or replace function private.drives_order(p_order text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.deliveries d where d.order_id = p_order and d.driver_id = auth.uid() and d.status <> 'Declined');
$$;
create or replace function private.is_driver() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'driver' and p.active);
$$;
create or replace function private.notify(p_customer uuid, p_text text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (customer_id, text) select p_customer, p_text where p_customer is not null;
$$;
grant execute on function private.owns_order(text), private.drives_order(text), private.is_driver() to authenticated;

alter table public.vehicles enable row level security;
alter table public.drivers enable row level security;
alter table public.orders enable row level security;
alter table public.deliveries enable row level security;
alter table public.preorders enable row level security;
alter table public.notifications enable row level security;

create policy "staff read vehicles" on public.vehicles for select to authenticated using ((select private.is_staff()));
create policy "managers add vehicles" on public.vehicles for insert to authenticated with check ((select private.can_manage()));
create policy "managers edit vehicles" on public.vehicles for update to authenticated using ((select private.can_manage())) with check ((select private.can_manage()));
create policy "staff read drivers" on public.drivers for select to authenticated using ((select private.is_staff()));
create policy "managers edit drivers" on public.drivers for update to authenticated using ((select private.can_manage())) with check ((select private.can_manage()));
create policy "read orders" on public.orders for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.can_manage()) or private.drives_order(id));
create policy "read deliveries" on public.deliveries for select to authenticated
  using (driver_id = (select auth.uid()) or (select private.can_manage()) or private.owns_order(order_id));
create policy "read preorders" on public.preorders for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.can_manage()));
create policy "read own notifications" on public.notifications for select to authenticated using (customer_id = (select auth.uid()));
create policy "mark own notifications read" on public.notifications for update to authenticated using (customer_id = (select auth.uid())) with check (customer_id = (select auth.uid()));

revoke all on public.vehicles, public.drivers, public.orders, public.deliveries, public.preorders, public.notifications from anon, authenticated;
grant select on public.vehicles, public.drivers, public.orders, public.deliveries, public.preorders, public.notifications to authenticated;
grant insert (id, plate, type, active) on public.vehicles to authenticated;
grant update (plate, type, active) on public.vehicles to authenticated;
grant update (vehicle_id, photo_url, updated_at) on public.drivers to authenticated;
grant update (read) on public.notifications to authenticated;
revoke all on sequence public.order_no, public.preorder_no from anon, authenticated;

-- ---------- creating an order (prices and stock checked here) ----------
create or replace function private.create_order(p_customer uuid, p_name text, p_phone text, p_source text, p_items jsonb,
  p_fulfilment text, p_address text, p_landmark text, p_lat double precision, p_lng double precision, p_method text, p_notes text, p_from_preorder text)
returns text language plpgsql security definer set search_path = '' as $$
declare r record; lines jsonb := '[]'; total numeric := 0; oid text; tiers text[] := '{}'; cur int; pay text; st text; base numeric; off numeric;
begin
  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception 'The order has no items.'; end if;
  if p_fulfilment not in ('Pickup', 'Delivery') then raise exception 'Choose pickup or delivery.'; end if;
  if p_fulfilment = 'Delivery' and coalesce(trim(p_address), '') = '' and p_lat is null then raise exception 'Please give the delivery address or set the location on the map.'; end if;
  if p_method not in ('Cash', 'MoMo', 'Bank transfer', 'Bank cheque', 'To confirm') then raise exception 'Choose a payment method.'; end if;
  oid := 'YC-' || nextval('public.order_no');
  -- check and take the stock of each product once (cartons and bottles together)
  for r in select q.product_id, sum(q.qty * case when q.per = 'carton' then coalesce(p.per_carton, 1) else 1 end)::int as units
           from public.quote(p_items) q join public.products p on p.id = q.product_id group by q.product_id loop
    select stock into cur from public.products where id = r.product_id for update;
    if r.units > cur then raise exception 'We do not have enough % for that quantity right now. Reduce the quantity or pre-order it.', (select name from public.products where id = r.product_id); end if;
    update public.products set stock = cur - r.units, updated_at = now() where id = r.product_id;
    insert into public.stock_movements (product_id, change, stock_after, reason, ref, user_id)
    values (r.product_id, -r.units, cur - r.units, case when p_from_preorder is not null then 'Pre-order out' else 'Order out' end, oid, auth.uid());
  end loop;
  for r in select q.*, p.name, p.pack, p.per_carton, p.wholesale, p.retail, p.bottle_price from public.quote(p_items) q join public.products p on p.id = q.product_id loop
    if r.unit_price is null then raise exception '% has no price yet. Please call us for the price.', r.name; end if;
    if r.per = 'bottle' and r.per_carton is null then raise exception '% is sold by the carton only.', r.name; end if;
    -- normal (retail) price and offer price for this unit, to label the line
    base := case when r.per = 'carton' then coalesce(r.retail, r.wholesale) else coalesce(r.bottle_price, round(coalesce(r.retail, r.wholesale) / r.per_carton, 2)) end;
    select case when r.per = 'carton' then o.offer_price else round(o.offer_price / r.per_carton, 2) end into off from private.current_offer(r.product_id) o;
    lines := lines || jsonb_build_object('productId', r.product_id, 'name', r.name, 'pack', r.pack, 'qty', r.qty, 'per', r.per, 'perCarton', r.per_carton,
      'unit', r.unit_price, 'subtotal', r.subtotal,
      'tier', case when r.unit_price >= base then 'Retail' when off is not null and r.unit_price = off then 'Offer' else 'Wholesale' end);
    total := total + r.subtotal;
  end loop;
  select array_agg(x ->> 'tier') into tiers from jsonb_array_elements(lines) x;
  pay := case p_method when 'Bank cheque' then 'Pending clearance' when 'Cash' then 'Pay on ' || lower(p_fulfilment) when 'To confirm' then 'Awaiting confirmation' else 'Awaiting confirmation' end;
  st := case when p_method = 'Bank cheque' then 'Awaiting payment' else 'Received' end;
  insert into public.orders (id, customer_id, customer_name, phone, source, created_by, lines, total, order_type, fulfilment, address, landmark, lat, lng, payment_method, payment_status, status, notes, from_preorder)
  values (oid, p_customer, coalesce(p_name, ''), coalesce(p_phone, ''), p_source, auth.uid(), lines, total,
          case when jsonb_array_length(lines) > 1 then 'Bulk' else tiers[1] end, p_fulfilment,
          case when p_fulfilment = 'Delivery' then left(p_address, 300) end, case when p_fulfilment = 'Delivery' then left(p_landmark, 200) end,
          case when p_fulfilment = 'Delivery' then p_lat end, case when p_fulfilment = 'Delivery' then p_lng end,
          p_method, pay, st, left(coalesce(p_notes, ''), 500), p_from_preorder);
  return oid;
end $$;

-- Website (customer) and company app (phone, walk-in, WhatsApp orders).
create or replace function public.place_order(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare me public.profiles; oid text; cust uuid; nm text; ph text; src text;
begin
  select * into me from public.profiles where id = auth.uid() and active;
  if me.id is null then raise exception 'Please sign in.'; end if;
  if me.kind = 'customer' then
    cust := me.id; nm := coalesce(nullif(me.business, ''), me.name); ph := me.phone; src := 'Online';
  elsif private.can_manage() then
    src := coalesce(p ->> 'source', 'Phone');
    if src not in ('Phone', 'Walk-in', 'WhatsApp') then raise exception 'Choose where the order came from.'; end if;
    cust := nullif(p ->> 'customer_id', '')::uuid; nm := coalesce(nullif(trim(p ->> 'customer_name'), ''), 'Walk-in customer'); ph := coalesce(p ->> 'phone', '');
  else
    raise exception 'Not allowed to place orders.';
  end if;
  oid := private.create_order(cust, nm, ph, src, p -> 'items', p ->> 'fulfilment', p ->> 'address', p ->> 'landmark',
    (p ->> 'lat')::double precision, (p ->> 'lng')::double precision, coalesce(p ->> 'method', 'Cash'), p ->> 'notes', null);
  if me.kind = 'customer' and coalesce((p ->> 'save_location')::boolean, false) and p ->> 'fulfilment' = 'Delivery' then
    update public.profiles set address = coalesce(nullif(p ->> 'address', ''), address), landmark = coalesce(p ->> 'landmark', ''),
      lat = (p ->> 'lat')::double precision, lng = (p ->> 'lng')::double precision where id = me.id;
  end if;
  return oid;
end $$;

create or replace function private.restore_stock(p_order text) returns void
language plpgsql security definer set search_path = '' as $$
declare m record; nxt int;
begin
  if exists (select 1 from public.stock_movements where ref = p_order and reason = 'Cancelled order back in') then return; end if;
  for m in select product_id, -sum(change)::int as qty from public.stock_movements where ref = p_order and reason in ('Order out', 'Pre-order out') group by product_id loop
    update public.products set stock = stock + m.qty, updated_at = now() where id = m.product_id returning stock into nxt;
    insert into public.stock_movements (product_id, change, stock_after, reason, ref, user_id) values (m.product_id, m.qty, nxt, 'Cancelled order back in', p_order, auth.uid());
  end loop;
end $$;

-- Customer cancels their own order while it has not been confirmed.
create or replace function public.cancel_my_order(p_order text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order and customer_id = auth.uid() for update;
  if o.id is null or o.status not in ('Received', 'Awaiting payment') then raise exception 'This order can no longer be cancelled. Please call 0244 099 138.'; end if;
  perform private.restore_stock(o.id);
  update public.orders set status = 'Cancelled', updated_at = now(), updated_by = auth.uid() where id = o.id;
end $$;

-- Staff move an order along: Confirmed, Preparing, Ready for pickup, Collected, Delivered, Cancelled.
create or replace function public.set_order_status(p_order text, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  if not private.can_manage() then raise exception 'Only admin and warehouse staff can change orders.'; end if;
  if p_status not in ('Received', 'Confirmed', 'Preparing', 'Ready for pickup', 'Collected', 'Delivered', 'Cancelled') then raise exception 'Unknown status.'; end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'Unknown order.'; end if;
  if o.status = 'Cancelled' then raise exception 'This order is cancelled.'; end if;
  if p_status = 'Cancelled' then
    perform private.restore_stock(o.id);
    update public.deliveries set status = 'Cancelled' where order_id = o.id and status in ('Assigned', 'Accepted', 'On the way');
  end if;
  if p_status = 'Delivered' then
    update public.deliveries set status = 'Delivered', delivered_at = now(), delivered_note = coalesce(delivered_note, 'Recorded by staff') where order_id = o.id and status in ('Assigned', 'Accepted', 'On the way');
  end if;
  update public.orders set status = p_status, updated_at = now(), updated_by = auth.uid() where id = o.id;
  if p_status in ('Confirmed', 'Ready for pickup', 'Cancelled', 'Delivered') then perform private.notify(o.customer_id, 'Order ' || o.id || ': ' || lower(p_status) || '.'); end if;
end $$;

create or replace function public.confirm_payment(p_order text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  if not private.can_manage() then raise exception 'Only admin and warehouse staff can confirm payments.'; end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'Unknown order.'; end if;
  update public.orders set payment_status = case when payment_method = 'Bank cheque' then 'Cleared' else 'Paid' end, payment_cleared_at = now(), payment_confirmed_by = auth.uid(),
    status = case when status = 'Awaiting payment' then 'Received' else status end, updated_at = now(), updated_by = auth.uid() where id = o.id;
  perform private.notify(o.customer_id, 'Payment for order ' || o.id || ' confirmed (' || o.payment_method || ').');
end $$;

-- ---------- deliveries ----------
create or replace function public.assign_delivery(p_order text, p_driver uuid, p_vehicle text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare o public.orders; did bigint;
begin
  if not private.can_manage() then raise exception 'Only admin and warehouse staff can assign deliveries.'; end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'Unknown order.'; end if;
  if o.fulfilment <> 'Delivery' then raise exception 'This order is for pickup.'; end if;
  if o.status not in ('Confirmed', 'Preparing') then raise exception 'Confirm the order before assigning a driver.'; end if;
  if not exists (select 1 from public.profiles where id = p_driver and role = 'driver' and active) then raise exception 'Choose a driver.'; end if;
  if not exists (select 1 from public.vehicles where id = p_vehicle and active) then raise exception 'Choose a truck.'; end if;
  insert into public.deliveries (order_id, driver_id, vehicle_id, assigned_by) values (o.id, p_driver, p_vehicle, auth.uid()) returning id into did;
  update public.orders set status = 'Driver assigned', updated_at = now(), updated_by = auth.uid() where id = o.id;
  return did;
end $$;

-- Staff take a delivery back (e.g. to give it to another driver).
create or replace function public.unassign_delivery(p_delivery bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.deliveries;
begin
  if not private.can_manage() then raise exception 'Only admin and warehouse staff can change deliveries.'; end if;
  select * into d from public.deliveries where id = p_delivery for update;
  if d.id is null or d.status not in ('Assigned', 'Accepted', 'On the way') then raise exception 'This delivery is not active.'; end if;
  update public.deliveries set status = 'Cancelled' where id = d.id;
  update public.orders set status = 'Confirmed', updated_at = now(), updated_by = auth.uid() where id = d.order_id;
end $$;

-- Driver accepts or declines (with a reason) a delivery given to them.
create or replace function public.respond_delivery(p_delivery bigint, p_accept boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.deliveries;
begin
  select * into d from public.deliveries where id = p_delivery and driver_id = auth.uid() for update;
  if d.id is null or d.status <> 'Assigned' then raise exception 'This delivery is no longer waiting for you.'; end if;
  if p_accept then
    update public.deliveries set status = 'Accepted', responded_at = now() where id = d.id;
  else
    if coalesce(trim(p_reason), '') = '' then raise exception 'Please give a reason.'; end if;
    update public.deliveries set status = 'Declined', responded_at = now(), decline_reason = left(trim(p_reason), 300) where id = d.id;
    update public.orders set status = 'Confirmed', updated_at = now(), updated_by = auth.uid() where id = d.order_id;
  end if;
end $$;

create or replace function public.start_delivery(p_delivery bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.deliveries; o public.orders;
begin
  select * into d from public.deliveries where id = p_delivery and driver_id = auth.uid() for update;
  if d.id is null or d.status <> 'Accepted' then raise exception 'Accept the delivery first.'; end if;
  update public.deliveries set status = 'On the way', started_at = now() where id = d.id;
  update public.orders set status = 'Out for delivery', updated_at = now(), updated_by = auth.uid() where id = d.order_id returning * into o;
  perform private.notify(o.customer_id, 'Order ' || o.id || ' is on its way.');
end $$;

create or replace function public.complete_delivery(p_delivery bigint, p_lat double precision, p_lng double precision, p_note text, p_received_by text, p_cash_collected boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.deliveries; o public.orders;
begin
  select * into d from public.deliveries where id = p_delivery and driver_id = auth.uid() for update;
  if d.id is null or d.status <> 'On the way' then raise exception 'Start the delivery first.'; end if;
  update public.deliveries set status = 'Delivered', delivered_at = now(), delivered_lat = p_lat, delivered_lng = p_lng,
    delivered_note = left(p_note, 300), received_by = left(p_received_by, 120) where id = d.id;
  update public.orders set status = 'Delivered', updated_at = now(), updated_by = auth.uid(),
    payment_status = case when p_cash_collected and payment_method = 'Cash' then 'Paid' else payment_status end,
    payment_cleared_at = case when p_cash_collected and payment_method = 'Cash' then now() else payment_cleared_at end,
    payment_confirmed_by = case when p_cash_collected and payment_method = 'Cash' then auth.uid() else payment_confirmed_by end
  where id = d.order_id returning * into o;
  perform private.notify(o.customer_id, 'Order ' || o.id || ' was delivered.');
end $$;

-- Driver signs in (online) or out (offline).
create or replace function public.driver_presence(p_online boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_driver() then return; end if;
  insert into public.drivers (id, online, last_seen) values (auth.uid(), p_online, now())
  on conflict (id) do update set online = p_online, last_seen = now();
end $$;

-- Drivers with their details and current status, for every company app user.
create or replace function public.list_drivers()
returns table (id uuid, name text, phone text, email text, active boolean, vehicle_id text, plate text, truck_type text, photo_url text,
               online boolean, last_seen timestamptz, status text, current_order text, delivered_today int, last_delivered timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.phone, p.email, p.active, d.vehicle_id, v.plate, v.type, d.photo_url, coalesce(d.online, false), d.last_seen,
    case when not coalesce(d.online, false) then 'Offline'
         when exists (select 1 from public.deliveries x where x.driver_id = p.id and x.status = 'On the way') then 'On delivery'
         when exists (select 1 from public.deliveries x where x.driver_id = p.id and x.status in ('Assigned', 'Accepted')) then 'Order given'
         else 'Available' end,
    (select x.order_id from public.deliveries x where x.driver_id = p.id and x.status in ('Assigned', 'Accepted', 'On the way') order by x.assigned_at desc limit 1),
    (select count(*)::int from public.deliveries x where x.driver_id = p.id and x.status = 'Delivered' and x.delivered_at >= date_trunc('day', now() at time zone 'Africa/Accra') at time zone 'Africa/Accra'),
    (select max(x.delivered_at) from public.deliveries x where x.driver_id = p.id and x.status = 'Delivered')
  from public.profiles p left join public.drivers d on d.id = p.id left join public.vehicles v on v.id = d.vehicle_id
  where p.role = 'driver' and (select private.is_staff())
  order by p.name;
$$;

-- Customer website: the driver of each of my orders (only my own orders).
create or replace function public.my_order_drivers()
returns table (order_id text, delivery_status text, driver_name text, driver_phone text, photo_url text, plate text, truck_type text, assigned_at timestamptz, started_at timestamptz, delivered_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select distinct on (x.order_id) x.order_id, x.status, p.name, p.phone, d.photo_url, v.plate, v.type, x.assigned_at, x.started_at, x.delivered_at
  from public.deliveries x join public.orders o on o.id = x.order_id and o.customer_id = auth.uid()
  join public.profiles p on p.id = x.driver_id left join public.drivers d on d.id = x.driver_id left join public.vehicles v on v.id = x.vehicle_id
  where x.status in ('Accepted', 'On the way', 'Delivered')
  order by x.order_id, x.assigned_at desc;
$$;

-- ---------- pre-orders ----------
create or replace function public.create_preorder(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare me public.profiles; pid text; per text := case when p ->> 'per' = 'bottle' then 'bottle' else 'carton' end;
begin
  select * into me from public.profiles where id = auth.uid() and active;
  if me.id is null then raise exception 'Please sign in.'; end if;
  if not exists (select 1 from public.products where id = p ->> 'product_id' and active) then raise exception 'Unknown product.'; end if;
  if me.kind = 'customer' then
    insert into public.preorders (customer_id, customer_name, phone, product_id, qty, per, created_by)
    values (me.id, coalesce(nullif(me.business, ''), me.name), me.phone, p ->> 'product_id', (p ->> 'qty')::int, per, me.id) returning id into pid;
  elsif private.can_manage() then
    insert into public.preorders (customer_id, customer_name, phone, product_id, qty, per, created_by)
    values (nullif(p ->> 'customer_id', '')::uuid, coalesce(p ->> 'customer_name', ''), coalesce(p ->> 'phone', ''), p ->> 'product_id', (p ->> 'qty')::int, per, me.id) returning id into pid;
  else raise exception 'Not allowed.'; end if;
  return pid;
end $$;

create or replace function public.cancel_preorder(p_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.preorders set status = 'Cancelled' where id = p_id and status = 'Pending' and (customer_id = auth.uid() or private.can_manage());
  if not found then raise exception 'This pre-order cannot be cancelled.'; end if;
end $$;

-- Staff record a delivery of new stock (in bottles); pending pre-orders are fulfilled oldest first.
create or replace function public.restock(p_product text, p_units int, p_ref text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cur int; nxt int; po record; oid text; done jsonb := '[]'; n int; need int;
begin
  if not private.can_manage() then raise exception 'Only admin and warehouse staff can record new stock.'; end if;
  if p_units is null or p_units < 1 then raise exception 'Enter the quantity received.'; end if;
  select stock, coalesce(per_carton, 1) into cur, n from public.products where id = p_product for update;
  if cur is null then raise exception 'Unknown product.'; end if;
  nxt := cur + p_units;
  update public.products set stock = nxt, updated_at = now(), updated_by = auth.uid() where id = p_product;
  insert into public.stock_movements (product_id, change, stock_after, reason, ref, user_id) values (p_product, p_units, nxt, 'Restock in', left(p_ref, 80), auth.uid());
  for po in select * from public.preorders where product_id = p_product and status = 'Pending' order by created_at loop
    need := po.qty * (case when po.per = 'carton' then n else 1 end);
    if need > (select stock from public.products where id = p_product) then continue; end if;
    -- skip pre-orders that cannot be priced yet (no price, or bottles before the pack size is known)
    if private.price_for(po.product_id, po.per, 1) is null then continue; end if;
    oid := private.create_order(po.customer_id, po.customer_name, po.phone, 'Pre-order', jsonb_build_array(jsonb_build_object('id', po.product_id, 'qty', po.qty, 'per', po.per)),
      'Pickup', null, null, null, null, 'To confirm', null, po.id);
    update public.preorders set status = 'Fulfilled', fulfilled_at = now(), order_id = oid where id = po.id;
    perform private.notify(po.customer_id, 'Good news: ' || (select name from public.products where id = p_product) || ' is back in stock. Your pre-order ' || po.id || ' is now order ' || oid || '.');
    done := done || jsonb_build_object('preorder', po.id, 'order', oid);
  end loop;
  return done;
end $$;

revoke all on function private.price_for(text, text, int), private.create_order(uuid, text, text, text, jsonb, text, text, text, double precision, double precision, text, text, text),
  private.restore_stock(text), private.notify(uuid, text), private.ensure_driver() from public, anon, authenticated;
revoke all on function public.get_catalogue(), public.quote(jsonb), public.set_per_carton(text, int), public.place_order(jsonb), public.cancel_my_order(text),
  public.set_order_status(text, text), public.confirm_payment(text), public.assign_delivery(text, uuid, text), public.unassign_delivery(bigint),
  public.respond_delivery(bigint, boolean, text), public.start_delivery(bigint), public.complete_delivery(bigint, double precision, double precision, text, text, boolean),
  public.driver_presence(boolean), public.list_drivers(), public.my_order_drivers(), public.create_preorder(jsonb), public.cancel_preorder(text), public.restock(text, int, text) from public, anon;
grant execute on function public.get_catalogue(), public.quote(jsonb) to anon, authenticated;
grant execute on function public.set_per_carton(text, int), public.place_order(jsonb), public.cancel_my_order(text),
  public.set_order_status(text, text), public.confirm_payment(text), public.assign_delivery(text, uuid, text), public.unassign_delivery(bigint),
  public.respond_delivery(bigint, boolean, text), public.start_delivery(bigint), public.complete_delivery(bigint, double precision, double precision, text, text, boolean),
  public.driver_presence(boolean), public.list_drivers(), public.my_order_drivers(), public.create_preorder(jsonb), public.cancel_preorder(text), public.restock(text, int, text) to authenticated;

-- Driver photos go in the product-photos bucket under drivers/ (admin and staff upload).

-- Live updates: the driver's phone hears about a new delivery at once.
alter publication supabase_realtime add table public.orders, public.deliveries, public.drivers;
