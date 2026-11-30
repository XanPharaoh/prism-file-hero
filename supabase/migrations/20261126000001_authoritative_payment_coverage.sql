-- Paid authorization must follow current payment coverage, not a cached user_plans projection.
-- A renewal webhook may lag, and an expired period may never produce another event; both directions
-- are handled by reading the allowlisted captured-payment window on every quota decision.
begin;

create or replace function public.check_usage_limit(
  p_user_id text,
  p_tracking_key text,
  p_ip_address text,
  p_tool_id text,
  p_ai_pages integer,
  p_operations integer,
  p_page_count integer
)
returns table (
  allowed boolean, reason text, plan text,
  ai_pages_used bigint, ai_pages_limit integer,
  tool_used bigint, tool_limit integer,
  global_used bigint, global_cap integer,
  next_reset timestamptz
)
language plpgsql
security definer
set search_path = 'public'
as $fn$
declare
  v_plan text := 'free';
  v_feature text;
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Africa/Johannesburg') at time zone 'Africa/Johannesburg';
  v_month text := to_char(now(), 'YYYY-MM');
  v_month_ai bigint := 0;
  v_ip_ai bigint := 0;
  v_tool bigint := 0;
  v_global bigint := 0;
  v_month_limit integer := 0;
  v_tool_limit integer;
  v_global_limit integer;
  v_is_premium boolean := false;
begin
  if p_ai_pages < 0 or p_operations < 0 or p_page_count <= 0 then
    return query select false, 'Invalid usage request', v_plan, 0::bigint, v_month_limit, 0::bigint, 0, 0::bigint, 0, v_day_start + interval '1 day'; return;
  end if;

  if p_tool_id not in (
    'merge','split','compress','rotate','delete-pages','extract-pages','reorder-pages','page-numbers',
    'header-footer','crop-resize','remove-blank-pages','n-up','auto-rotate','stamp','watermark',
    'metadata-edit','pdf-repair','flatten-pdf','pdf-to-jpg','jpg-to-pdf','pdf-to-text','pdf-to-docx',
    'extract-images','scan-effect','invert-colors','portfolio-statements','protect','unlock-pdf',
    'sanitize','redact','pdf-to-excel','ocr','ocr-to-md','pdf-to-word','compare','grammar-check',
    'pdf-qa','pdf-summary'
  ) then
    return query select false, 'Unknown tool', v_plan, 0::bigint, v_month_limit, 0::bigint, 0, 0::bigint, 0, v_day_start + interval '1 day'; return;
  end if;

  v_is_premium := p_tool_id in (
    'pdf-to-excel','ocr','ocr-to-md','pdf-to-word','redact','compare','grammar-check','pdf-qa','pdf-summary'
  );

  v_feature := case when p_ai_pages > 0 then 'ai' else 'local' end;

  if p_user_id is not null then
    select coalesce((
      select bp.plan
        from public.billing_subscriptions s
        join public.billing_price_plans bp on bp.price_id = s.plan_id
        join public.billing_payments pp on pp.subscription_id = s.subscription_id
       where s.user_id = p_user_id
         and pp.status = 'captured'
         and pp.currency = 'USD'
         and pp.period_end > now()
       order by pp.period_end desc
       limit 1
    ), 'free') into v_plan;
  end if;

  v_month_limit := case v_plan when 'pro' then 500 when 'business' then -1 else 0 end;
  v_tool_limit := case when v_plan = 'free' then (case v_feature when 'ai' then 0 else 5 end) else -1 end;
  v_global_limit := case when v_plan = 'free' then (case v_feature when 'ai' then 0 else 15 end) else -1 end;

  if v_plan = 'free' and (v_is_premium or p_ai_pages > 0) then
    return query select false, 'This tool needs a paid plan', v_plan, 0::bigint, v_month_limit, 0::bigint, v_tool_limit, 0::bigint, v_global_limit, v_day_start + interval '1 day'; return;
  end if;

  select coalesce(sum(ai_pages), 0) into v_month_ai from public.usage_logs
    where tracking_key = p_tracking_key and month = v_month and status in ('SUCCESS', 'PENDING')
      and (status = 'SUCCESS' or created_at > now() - interval '15 minutes');

  select coalesce(sum(ai_pages), 0) into v_ip_ai from public.usage_logs
    where ip_address = p_ip_address and month = v_month and status in ('SUCCESS', 'PENDING')
      and (status = 'SUCCESS' or created_at > now() - interval '15 minutes');

  select coalesce(sum(page_count), 0) into v_tool from public.usage_logs
    where tracking_key = p_tracking_key and tool_id = p_tool_id and feature_type = v_feature and created_at >= v_day_start
      and status in ('SUCCESS', 'PENDING') and (status = 'SUCCESS' or created_at > now() - interval '15 minutes');

  select coalesce(sum(page_count), 0) into v_global from public.usage_logs
    where tracking_key = p_tracking_key and feature_type = v_feature and created_at >= v_day_start
      and status in ('SUCCESS', 'PENDING') and (status = 'SUCCESS' or created_at > now() - interval '15 minutes');

  if v_tool_limit <> -1 and v_tool + p_page_count > v_tool_limit then
    return query select false, 'Per-tool daily limit reached', v_plan, v_month_ai, v_month_limit, v_tool, v_tool_limit, v_global, v_global_limit, v_day_start + interval '1 day'; return;
  end if;
  if v_global_limit <> -1 and v_global + p_page_count > v_global_limit then
    return query select false, 'Daily global limit reached', v_plan, v_month_ai, v_month_limit, v_tool, v_tool_limit, v_global, v_global_limit, v_day_start + interval '1 day'; return;
  end if;
  if v_month_limit <> -1 and v_month_ai + p_ai_pages > v_month_limit then
    return query select false, 'Monthly plan limit reached', v_plan, v_month_ai, v_month_limit, v_tool, v_tool_limit, v_global, v_global_limit, v_day_start + interval '1 day'; return;
  end if;
  if p_user_id is null and v_ip_ai + p_ai_pages > 50 then
    return query select false, 'Network usage limit reached', v_plan, v_month_ai, v_month_limit, v_tool, v_tool_limit, v_global, v_global_limit, v_day_start + interval '1 day'; return;
  end if;

  return query select true, null::text, v_plan, v_month_ai, v_month_limit, v_tool, v_tool_limit, v_global, v_global_limit, v_day_start + interval '1 day';
end
$fn$;

revoke all on function public.check_usage_limit(text, text, text, text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.check_usage_limit(text, text, text, text, integer, integer, integer) to service_role;

commit;
