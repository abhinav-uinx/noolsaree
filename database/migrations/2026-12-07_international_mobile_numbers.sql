-- Run once in Supabase → SQL Editor → New query → paste → Run.
-- Lets customers order with mobile numbers from other countries (e.g. Saudi Arabia: +966 5xxxxxxxx).
-- Indian numbers keep working exactly as before. Matches frontend/src/lib/phone.js.

create or replace function public.valid_phone(p text) returns boolean
  language sql immutable security invoker set search_path = public
as $$
  with v as (select regexp_replace(coalesce(p,''), '[^0-9]', '', 'g') d, left(trim(coalesce(p,'')), 1) = '+' intl)
  select case
    when d ~ '^91[6-9][0-9]{9}$' or (not intl and d ~ '^[6-9][0-9]{9}$') then true   -- India
    when d ~ '^966' then d ~ '^9665[0-9]{8}$'          -- Saudi Arabia  +966 5xxxxxxxx
    when d ~ '^971' then d ~ '^9715[0-9]{8}$'          -- UAE           +971 5xxxxxxxx
    when d ~ '^974' then d ~ '^974[3567][0-9]{7}$'     -- Qatar
    when d ~ '^965' then d ~ '^965[569][0-9]{7}$'      -- Kuwait
    when d ~ '^968' then d ~ '^968[79][0-9]{7}$'       -- Oman
    when d ~ '^973' then d ~ '^973[36][0-9]{7}$'       -- Bahrain
    when intl then d ~ '^[1-9][0-9]{7,14}$'            -- any other country
    else false end
  from v;
$$;

create or replace function public.place_order(p_ship jsonb, p_note text default ''::text, p_payment text default 'cod'::text)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid(); v_sale int; v_order bigint; v_no text; v_mrp int := 0; v_pay int := 0; n int := 0; r record; v_pct int; v_unit int;
  f text;
begin
  if uid is null then raise exception 'Please sign in to place an order.'; end if;
  foreach f in array array['name','phone','line1','city','state','pincode'] loop
    if coalesce(trim(p_ship->>f), '') = '' then raise exception 'Please fill in the % field.', f; end if;
  end loop;
  if lower(coalesce(nullif(trim(p_ship->>'country'), ''), 'India')) = 'india' then
    if (p_ship->>'pincode') !~ '^[1-9][0-9]{5}$' then raise exception 'Enter a valid 6-digit PIN code.'; end if;
  elsif length(p_ship->>'pincode') > 12 then raise exception 'Enter a valid postal code.';
  end if;
  if length(p_ship->>'phone') > 20 or not public.valid_phone(p_ship->>'phone') then raise exception 'Enter a valid mobile number with its country code.'; end if;
  if p_payment not in ('cod','upi_on_confirmation') then raise exception 'Unknown payment method.'; end if;

  insert into public.customers (uuid, name, email)
    select id, coalesce(raw_user_meta_data->>'full_name',''), email from auth.users where id = uid
    on conflict (uuid) do nothing;
  select coalesce((value->>'pct')::int, 0) into v_sale from public.site_settings where key = 'sale';
  v_sale := coalesce(v_sale, 0);

  insert into public.orders (customer_uuid, ship_name, ship_phone, ship_line1, ship_line2, ship_city, ship_state, ship_pincode, ship_country, note, payment_method, expected_delivery)
  values (uid, trim(p_ship->>'name'), trim(p_ship->>'phone'), trim(p_ship->>'line1'), coalesce(trim(p_ship->>'line2'),''),
          trim(p_ship->>'city'), trim(p_ship->>'state'), trim(p_ship->>'pincode'),
          left(coalesce(nullif(trim(p_ship->>'country'), ''), 'India'), 60), left(coalesce(p_note,''), 500), p_payment, current_date + 7)
  returning id, order_number into v_order, v_no;

  for r in select c.qty, c.size, p.* from public.cart_items c join public.products p on p.id = c.product_id
           where c.user_id = uid and p.active order by c.created_at loop
    v_pct := greatest(coalesce(r.discount_pct,0), v_sale);
    v_unit := round(r.price * (100 - v_pct) / 100.0)::int;
    insert into public.ordered_items (order_id, product_id, sku, name, type_label, image, size, qty, mrp, discount_pct, unit_price)
    values (v_order, r.id, r.sku, r.name, coalesce(r.type_label,''), coalesce(r.image,''), coalesce(r.size,''), r.qty, r.price, v_pct, v_unit);
    v_mrp := v_mrp + r.price * r.qty; v_pay := v_pay + v_unit * r.qty; n := n + 1;
  end loop;
  if n = 0 then raise exception 'Your bag is empty.'; end if;

  update public.orders set subtotal = v_mrp, discount = v_mrp - v_pay, total = v_pay where id = v_order;
  delete from public.cart_items where user_id = uid;
  return jsonb_build_object('id', v_order, 'order_number', v_no, 'total', v_pay);
end $function$;

-- quick check (should show true, true, false):
select public.valid_phone('+966 512345678'), public.valid_phone('+91 9876543210'), public.valid_phone('+966 412345678');
