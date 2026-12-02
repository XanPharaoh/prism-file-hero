-- Cancel-save reasons: the one-line "what made you stop" is stored, never theatre. Deny-all RLS like
-- every other billing table: rows are written and read by the Worker's service role only, and the
-- endpoint derives user_id from the verified token, never from the request body.
create table if not exists public.billing_feedback (
  id              uuid primary key default gen_random_uuid(),
  user_id         text not null,
  subscription_id text,
  action          text not null check (action in ('pause_offered', 'stop_renewal')),
  reason          text,
  created_at      timestamptz not null default now()
);

alter table public.billing_feedback enable row level security;

create index if not exists billing_feedback_user_idx
  on public.billing_feedback (user_id, created_at desc);
