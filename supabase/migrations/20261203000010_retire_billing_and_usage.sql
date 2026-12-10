-- 20261203000010_retire_billing_and_usage.sql
-- Retires the former customer billing and usage ledger. Apply to production only after a verified backup and explicit owner approval.
--
-- Prism File Hero is a free project now. No plan, entitlement, meter, or payment row is read by anything:
-- Plan A removed the AI tools that called the meter and Plan B removed the pages, routes, and Worker handlers
-- that read plans, coverage, and billing history. What is left in this file is the store those features wrote
-- to. Keeping it would hold customer payment history for software that can no longer charge anyone.
--
-- Every object below was read out of the catalog of a fresh install with all earlier migrations applied, not
-- recalled — see docs/superpowers/plans/notes/B-discovery.md, the "Billing objects" and "Extra objects"
-- sections. The argument types are part of a function's identity: a drop whose signature does not match a real
-- function succeeds while removing nothing, so the types are spelled out rather than left to the name alone.
--
-- No drop line here lets Postgres take dependent objects with it. If one fails because something still depends
-- on the object, that dependent object gets its own explicit drop line above it and the discovery file records
-- the find. Order: functions first, then tables, children before their parents.

drop function if exists public.apply_paypal_event(text, text, jsonb, jsonb);
drop function if exists public.begin_paypal_subscription(text, text, text);
drop function if exists public.set_payment_coverage(text, timestamptz, timestamptz);
drop function if exists public.refresh_payment_refund_state(text, text);
drop function if exists public.refresh_user_coverage(text);
drop function if exists public.get_user_entitlement(text);
drop function if exists public.resolve_plan_for_price(text);
drop function if exists public.ensure_billing_customer(text, text);
drop function if exists public.reserve_usage(uuid, text, text, text, text, integer, integer, integer);
drop function if exists public.settle_usage(uuid, text, text);
drop function if exists public.check_usage_limit(text, text, text, text, integer, integer, integer);

drop table if exists public.billing_payment_refunds;
drop table if exists public.billing_payments;
drop table if exists public.billing_feedback;
drop table if exists public.billing_events;
drop table if exists public.billing_subscriptions;
drop table if exists public.billing_customers;
drop table if exists public.billing_price_plans;
drop table if exists public.usage_logs;
drop table if exists public.user_plans;
