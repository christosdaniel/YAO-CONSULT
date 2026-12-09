-- Admin and warehouse staff see every customer account, with their last sign-in.
-- Drivers and customers get nothing. Staff still cannot read profiles or login_events directly.
create or replace function public.list_customers()
returns table (id uuid, email text, name text, business text, phone text, address text, active boolean, created_at timestamptz, last_sign_in timestamptz, sign_ins bigint)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.email, p.name, p.business, p.phone, p.address, p.active, p.created_at,
         max(e.created_at) filter (where e.event = 'sign_in'), count(e.id) filter (where e.event = 'sign_in')
  from public.profiles p
  left join public.login_events e on e.user_id = p.id and e.app = 'website'
  where p.kind = 'customer' and (select private.can_manage())
  group by p.id
  order by p.created_at desc;
$$;
revoke all on function public.list_customers() from public, anon;
grant execute on function public.list_customers() to authenticated;
