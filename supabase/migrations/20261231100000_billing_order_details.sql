alter table public.sales
  add column if not exists waiter_name text,
  add column if not exists table_number text,
  add column if not exists status text not null default 'paid';

alter table public.restaurant_settings
  add column if not exists next_invoice_number bigint not null default 1;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'sales_status_check'
      and conrelid = 'public.sales'::regclass
  ) then
    alter table public.sales
      add constraint sales_status_check
      check (status in ('paid', 'pending'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'restaurant_settings_next_invoice_number_check'
      and conrelid = 'public.restaurant_settings'::regclass
  ) then
    alter table public.restaurant_settings
      add constraint restaurant_settings_next_invoice_number_check
      check (next_invoice_number > 0);
  end if;
end
$$;

insert into public.restaurant_settings (owner_id, next_invoice_number)
select
  owner_id,
  coalesce(max(substring(invoice from '([0-9]+)$')::bigint), 0) + 1
from public.sales
group by owner_id
on conflict (owner_id) do update
set next_invoice_number = greatest(
  public.restaurant_settings.next_invoice_number,
  excluded.next_invoice_number
);

create index if not exists sales_owner_status_created_idx
  on public.sales (owner_id, status, created_at desc);

create or replace function public.assign_sale_invoice()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  selected_prefix text;
  selected_number bigint;
begin
  if new.invoice is null or btrim(new.invoice) = '' then
    insert into public.restaurant_settings (owner_id, next_invoice_number)
    values (new.owner_id, 2)
    on conflict (owner_id) do update
      set next_invoice_number =
        public.restaurant_settings.next_invoice_number + 1
    returning invoice_prefix, next_invoice_number - 1
      into selected_prefix, selected_number;

    new.invoice := coalesce(nullif(btrim(selected_prefix), ''), 'KGF')
      || '-' || lpad(
        selected_number::text,
        greatest(3, char_length(selected_number::text)),
        '0'
      );
  end if;

  return new;
end;
$$;

drop trigger if exists sales_assign_invoice on public.sales;
create trigger sales_assign_invoice
  before insert on public.sales
  for each row execute function public.assign_sale_invoice();

create or replace function public.guard_paid_sale_updates()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if old.status <> 'pending'
    or new.status <> 'paid'
    or (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status')
  then
    raise exception using
      errcode = 'check_violation',
      message = 'Only pending bills can be marked paid, and paid bills are locked.';
  end if;

  return new;
end;
$$;

drop trigger if exists sales_guard_paid_updates on public.sales;
create trigger sales_guard_paid_updates
  before update on public.sales
  for each row execute function public.guard_paid_sale_updates();

grant update (status) on public.sales to authenticated;

drop policy if exists "Users mark their own pending sales paid" on public.sales;
create policy "Users mark their own pending sales paid"
  on public.sales for update to authenticated
  using ((select auth.uid()) = owner_id and status = 'pending')
  with check ((select auth.uid()) = owner_id and status = 'paid');
