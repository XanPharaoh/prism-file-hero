-- Refund delivery order is not guaranteed. Keep refund facts keyed by provider event so a capture
-- that arrives later can apply every earlier refund exactly once, and redelivered captures cannot
-- resurrect a refunded payment.
begin;

create table if not exists public.billing_payment_refunds (
  payment_id text not null,
  event_id text not null,
  kind text not null check (kind in ('refund', 'reversal')),
  amount numeric,
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (event_id)
);
create index if not exists billing_payment_refunds_payment_idx
  on public.billing_payment_refunds(payment_id, occurred_at);

alter table public.billing_payment_refunds enable row level security;
revoke all on table public.billing_payment_refunds from public, anon, authenticated;
grant all on table public.billing_payment_refunds to service_role;

create or replace function public.refresh_payment_refund_state(
  p_payment_id text,
  p_subscription_id text
)
returns void
language plpgsql
security definer
set search_path = 'public'
as $fn$
declare
  v_gross numeric;
  v_refunded numeric;
  v_full boolean;
  v_reversed boolean;
  v_last_event text;
begin
  select gross_amount into v_gross
    from public.billing_payments
   where payment_id = p_payment_id and subscription_id = p_subscription_id;
  if not found then return; end if;

  select coalesce(sum(amount), 0), bool_or(amount is null), bool_or(kind = 'reversal')
    into v_refunded, v_full, v_reversed
    from public.billing_payment_refunds
   where payment_id = p_payment_id;
  if v_refunded = 0 and not v_full and not v_reversed then return; end if;

  select event_id into v_last_event
    from public.billing_payment_refunds
   where payment_id = p_payment_id
   order by occurred_at desc, created_at desc
   limit 1;

  update public.billing_payments
     set refunded_amount = case when v_full then coalesce(v_gross, 0) else v_refunded end,
         status = case
           when v_reversed then 'reversed'
           when v_full then 'refunded'
           when v_gross is not null and v_refunded >= v_gross then 'refunded'
           else 'captured'
         end,
         voided_by_event_id = v_last_event,
         updated_at = now()
   where payment_id = p_payment_id and subscription_id = p_subscription_id;
end
$fn$;

revoke all on function public.refresh_payment_refund_state(text, text) from public, anon, authenticated;
grant execute on function public.refresh_payment_refund_state(text, text) to service_role;

drop function if exists public.apply_paypal_event(text, text, jsonb);

create or replace function public.apply_paypal_event(
  p_event_id text, p_event_type text, p_resource jsonb, p_coverage jsonb default null)
 returns text
 language plpgsql
 security definer
 set search_path = public
as $$
declare
  v_is_payment boolean;
  v_is_status boolean;
  v_is_refund boolean;
  v_sub text;
  v_user text;
  v_sale text;
  v_tier text;
  v_state text;
  v_captured timestamptz;
  v_occurred timestamptz;
  v_refund numeric;
  v_period_end timestamptz;
  v_period_start timestamptz;
  prior_occurred timestamptz;
begin
  if p_event_id is null then return 'invalid'; end if;
  if exists (select 1 from public.billing_events where event_id = p_event_id) then return 'duplicate'; end if;

  v_is_payment := p_event_type like 'PAYMENT.SALE%';
  v_is_refund  := p_event_type in ('PAYMENT.SALE.REFUNDED', 'PAYMENT.SALE.REVERSED');
  v_sale := case when v_is_refund
                 then coalesce(nullif(p_resource->>'sale_id', ''), nullif(p_resource->>'id', ''))
                 else coalesce(nullif(p_resource->>'id', ''), nullif(p_resource->>'transaction_id', '')) end;
  v_sub := case when not v_is_payment then p_resource->>'id'
                else coalesce(
                  nullif(p_resource->>'subscription_id', ''),
                  nullif(p_resource->>'billing_agreement_id', ''),
                  case when v_is_refund and v_sale is not null
                       then (select subscription_id from public.billing_payments where payment_id = v_sale) end)
           end;
  v_occurred := coalesce(nullif(p_resource->>'time_updated', ''), nullif(p_resource->>'update_time', ''),
                         nullif(p_resource->>'update_datetime', ''), nullif(p_resource->>'create_time', ''),
                         nullif(p_resource->>'billing_period_end_date', ''), now()::text)::timestamptz;

  insert into public.billing_events (event_id, event_type, occurred_at, subscription_id, payload)
    values (p_event_id, p_event_type, v_occurred, v_sub, p_resource);

  if v_is_refund and v_sale is not null then
    v_refund := (coalesce(nullif(p_resource #>> '{amount,total}', ''), nullif(p_resource #>> '{amount,value}', '')))::numeric;
    insert into public.billing_payment_refunds (payment_id, event_id, kind, amount, occurred_at)
      values (v_sale, p_event_id, case when p_event_type = 'PAYMENT.SALE.REVERSED' then 'reversal' else 'refund' end,
              v_refund, v_occurred)
      on conflict (event_id) do nothing;
    if v_sub is null then return 'pending_refund'; end if;
    perform public.refresh_payment_refund_state(v_sale, v_sub);
    perform public.refresh_user_coverage((select user_id from public.billing_subscriptions where subscription_id = v_sub));
    return 'applied';
  end if;

  if v_sub is null then return 'applied'; end if;

  v_is_status := not v_is_payment;
  if v_is_status then
    select last_occurred_at into prior_occurred from public.billing_subscriptions where subscription_id = v_sub for update;
    if prior_occurred is not null and v_occurred < prior_occurred then return 'out_of_order'; end if;
    v_state := case
      when p_event_type = 'BILLING.SUBSCRIPTION.SUSPENDED' then 'suspended'
      when p_event_type = 'BILLING.SUBSCRIPTION.CANCELLED' then 'canceled'
      when p_event_type = 'BILLING.SUBSCRIPTION.EXPIRED'   then 'expired'
      when p_event_type = 'BILLING.SUBSCRIPTION.PAYMENT.FAILED' then 'past_due'
      when coalesce(p_resource->>'status', '') <> '' then lower(p_resource->>'status')
      else 'updated' end;
    update public.billing_subscriptions
       set status = coalesce(nullif(p_resource->>'status', ''), status),
           last_event_id = p_event_id,
           last_occurred_at = greatest(coalesce(last_occurred_at, v_occurred), v_occurred),
           updated_at = now()
     where subscription_id = v_sub;
  else
    update public.billing_subscriptions
       set last_event_id = p_event_id,
           last_occurred_at = greatest(coalesce(last_occurred_at, v_occurred), v_occurred),
           updated_at = now()
     where subscription_id = v_sub;
  end if;

  select user_id into v_user from public.billing_subscriptions where subscription_id = v_sub;
  if v_user is null then return 'unlinked'; end if;

  if p_event_type = 'PAYMENT.SALE.COMPLETED' then
    select plan into v_tier from public.billing_subscriptions s
      join public.billing_price_plans bp on bp.price_id = s.plan_id
     where s.subscription_id = v_sub;
    if v_tier is null then return 'unmapped_plan'; end if;
    if v_sale is null then return 'applied'; end if;
    v_captured := coalesce(nullif(p_resource->>'update_time', '')::timestamptz,
                           nullif(p_resource->>'create_time', '')::timestamptz,
                           nullif(p_resource->>'time_updated', '')::timestamptz);
    v_period_start := coalesce(nullif(p_resource->>'billing_period_start_date', '')::timestamptz,
                               nullif(p_coverage->>'start', '')::timestamptz, v_captured);
    v_period_end   := coalesce(nullif(p_resource->>'billing_period_end_date', '')::timestamptz,
                               nullif(p_coverage->>'end', '')::timestamptz);
    insert into public.billing_payments
      (payment_id, subscription_id, user_id, currency, gross_amount, period_start, period_end, status, source_event_id, captured_at, updated_at)
      values (v_sale, v_sub, v_user,
              coalesce(nullif(p_resource #>> '{amount,currency}', ''), nullif(p_resource #>> '{amount,currency_code}', '')),
              (coalesce(nullif(p_resource #>> '{amount,total}', ''), nullif(p_resource #>> '{amount,value}', '')))::numeric,
              v_period_start, v_period_end,
              'captured', p_event_id, v_captured, now())
    on conflict (payment_id) do update
      set status = case when billing_payments.status in ('refunded', 'reversed')
                        then billing_payments.status else 'captured' end,
          currency = coalesce(billing_payments.currency, excluded.currency),
          gross_amount = coalesce(billing_payments.gross_amount, excluded.gross_amount),
          period_start = coalesce(billing_payments.period_start, excluded.period_start),
          period_end   = coalesce(billing_payments.period_end,   excluded.period_end),
          captured_at  = coalesce(billing_payments.captured_at,  excluded.captured_at),
          updated_at   = now();
    perform public.refresh_payment_refund_state(v_sale, v_sub);
  end if;

  perform public.refresh_user_coverage(v_user);
  return 'applied';
end $$;

revoke execute on function public.apply_paypal_event(text, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.apply_paypal_event(text, text, jsonb, jsonb) to service_role;

comment on function public.apply_paypal_event(text, text, jsonb, jsonb) is
  'Durable PayPal inbox. Refund facts are stored independently by event id and applied when the '
  'capture exists, so delivery order and redelivery cannot resurrect refunded coverage.';

commit;
