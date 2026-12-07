-- Run once in Supabase -> SQL Editor.
-- Stock tracking: every product gets a stock count. Orders reduce it, cancellations give it back,
-- and the admin can set it by hand (Sarees & products page).

alter table public.products add column if not exists stock integer not null default 10 check (stock >= 0);

-- cancelled order items go back on the shelf; re-activating one takes them off again
create or replace function public.ordered_items_stock() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if new.product_id is null then return new; end if;
  if old.status = 'active' and new.status = 'cancelled' then
    update public.products set stock = stock + new.qty, updated_at = now() where id = new.product_id;
  elsif old.status = 'cancelled' and new.status = 'active' then
    update public.products set stock = greatest(stock - new.qty, 0), updated_at = now() where id = new.product_id;
  end if;
  return new;
end $$;
drop trigger if exists ordered_items_stock on public.ordered_items;
create trigger ordered_items_stock after update of status on public.ordered_items
  for each row when (old.status is distinct from new.status) execute function public.ordered_items_stock();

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
           where c.user_id = uid and p.active order by c.product_id, c.created_at for update of p loop
    -- take the pieces out of stock (fails if someone else just bought the last ones)
    update public.products set stock = stock - r.qty, updated_at = now() where id = r.id and stock >= r.qty;
    if not found then
      raise exception 'Sorry, % is sold out or has fewer than % left. Please update your bag.', r.name, r.qty;
    end if;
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

select count(*) as products, sum(stock) as total_stock from public.products;
