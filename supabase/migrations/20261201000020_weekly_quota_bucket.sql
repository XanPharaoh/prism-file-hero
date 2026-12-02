-- Weekly quota bucket: one reset boundary for everybody, Monday 00:00 SAST. The bucket key is the
-- SAST calendar date of the week's Monday (YYYY-MM-DD), computed here and in
-- services/usageConfig.ts's getCurrentWeekKey so both layers count the same rows. Budgets are the old
-- monthly numbers scaled ×12/52 to keep a month's included usage unchanged: pro 500/month → 115/week,
-- anonymous IP cap 50/month → 12/week. Daily per-tool and global caps are unchanged (still SAST day).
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
  v_week text := to_char(
    date_trunc('day', now() at time zone 'Africa/Johannesburg')
      - ((extract(isodow from (now() at time zone 'Africa/Johannesburg'))::int - 1) || ' days')::interval,
    'YYYY-MM-DD'
  );
  v_week_ai bigint := 0;
  v_ip_ai bigint := 0;
  v_tool bigint := 0;
  v_global bigint := 0;
  v_week_limit integer := 0;
  v_tool_limit integer;
  v_global_limit integer;
  v_is_premium boolean := false;
begin
  if p_ai_pages < 0 or p_operations < 0 or p_page_count <= 0 then
    return query select false, 'Invalid usage request', v_plan, 0::bigint, v_week_limit, 0::bigint, 0, 0::bigint, 0, v_day_start + interval '1 day'; return;
  end if;

  if p_tool_id not in (
    'merge','split','compress','rotate','delete-pages','extract-pages','reorder-pages','page-numbers',
    'header-footer','crop-resize','remove-blank-pages','n-up','auto-rotate','stamp','watermark',
    'metadata-edit','pdf-repair','flatten-pdf','pdf-to-jpg','jpg-to-pdf','pdf-to-text','pdf-to-docx',
    'extract-images','scan-effect','invert-colors','portfolio-statements','protect','unlock-pdf',
    'sanitize','redact','pdf-to-excel','ocr','ocr-to-md','pdf-to-word','compare','grammar-check',
    'pdf-qa','pdf-summary'
  ) then
    return query select false, 'Unknown tool', v_plan, 0::bigint, v_week_limit, 0::bigint, 0, 0::bigint, 0, v_day_start + interval '1 day'; return;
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

  v_week_limit := case v_plan when 'pro' then 115 when 'business' then -1 else 0 end;
  v_tool_limit := case when v_plan = 'free' then (case v_feature when 'ai' then 0 else 5 end) else -1 end;
  v_global_limit := case when v_plan = 'free' then (case v_feature when 'ai' then 0 else 15 end) else -1 end;

  if v_plan = 'free' and (v_is_premium or p_ai_pages > 0) then
    return query select false, 'This tool needs a paid plan', v_plan, 0::bigint, v_week_limit, 0::bigint, v_tool_limit, 0::bigint, v_global_limit, v_day_start + interval '1 day'; return;
  end if;

  select coalesce(sum(ai_pages), 0) into v_week_ai from public.usage_logs
    where tracking_key = p_tracking_key and month = v_week and status in ('SUCCESS', 'PENDING')
      and (status = 'SUCCESS' or created_at > now() - interval '15 minutes');

  select coalesce(sum(ai_pages), 0) into v_ip_ai from public.usage_logs
    where ip_address = p_ip_address and month = v_week and status in ('SUCCESS', 'PENDING')
      and (status = 'SUCCESS' or created_at > now() - interval '15 minutes');

  select coalesce(sum(page_count), 0) into v_tool from public.usage_logs
    where tracking_key = p_tracking_key and tool_id = p_tool_id and feature_type = v_feature and created_at >= v_day_start
      and status in ('SUCCESS', 'PENDING') and (status = 'SUCCESS' or created_at > now() - interval '15 minutes');

  select coalesce(sum(page_count), 0) into v_global from public.usage_logs
    where tracking_key = p_tracking_key and feature_type = v_feature and created_at >= v_day_start
      and status in ('SUCCESS', 'PENDING') and (status = 'SUCCESS' or created_at > now() - interval '15 minutes');

  if v_tool_limit <> -1 and v_tool + p_page_count > v_tool_limit then
    return query select false, 'Per-tool daily limit reached', v_plan, v_week_ai, v_week_limit, v_tool, v_tool_limit, v_global, v_global_limit, v_day_start + interval '1 day'; return;
  end if;
  if v_global_limit <> -1 and v_global + p_page_count > v_global_limit then
    return query select false, 'Daily global limit reached', v_plan, v_week_ai, v_week_limit, v_tool, v_tool_limit, v_global, v_global_limit, v_day_start + interval '1 day'; return;
  end if;
  if v_week_limit <> -1 and v_week_ai + p_ai_pages > v_week_limit then
    return query select false, 'Weekly plan limit reached', v_plan, v_week_ai, v_week_limit, v_tool, v_tool_limit, v_global, v_global_limit, v_day_start + interval '1 day'; return;
  end if;
  if p_user_id is null and v_ip_ai + p_ai_pages > 12 then
    return query select false, 'Network usage limit reached', v_plan, v_week_ai, v_week_limit, v_tool, v_tool_limit, v_global, v_global_limit, v_day_start + interval '1 day'; return;
  end if;

  return query select true, null::text, v_plan, v_week_ai, v_week_limit, v_tool, v_tool_limit, v_global, v_global_limit, v_day_start + interval '1 day';
end
$fn$;

revoke all on function public.check_usage_limit(text, text, text, text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.check_usage_limit(text, text, text, text, integer, integer, integer) to service_role;

-- reserve_usage books the row under the SAME weekly bucket check_usage_limit counts; without this
-- it would insert 'YYYY-MM' keys that the week-keyed budget check could never see.
create or replace function public.reserve_usage(
  p_request_id uuid, p_user_id text, p_tracking_key text, p_ip_address text, p_tool_id text,
  p_ai_pages integer, p_operations integer, p_page_count integer
) returns table (
  allowed boolean, reason text, plan text, ai_pages_used bigint, ai_pages_limit integer,
  tool_used bigint, tool_limit integer, global_used bigint, global_cap integer, next_reset timestamptz
) language plpgsql security definer set search_path = public as $$
declare v_result record;
begin
  -- Serialize both the account and network budgets to close parallel-request races.
  perform pg_advisory_xact_lock(hashtext(p_tracking_key));
  perform pg_advisory_xact_lock(hashtext(p_ip_address));
  update public.usage_logs set status = 'ERROR', error_message = 'reservation expired', updated_at = now()
    where status = 'PENDING' and created_at < now() - interval '15 minutes'
      and (tracking_key = p_tracking_key or ip_address = p_ip_address);
  select * into v_result from public.check_usage_limit(p_user_id, p_tracking_key, p_ip_address, p_tool_id, p_ai_pages, p_operations, p_page_count);
  if v_result.allowed then
    insert into public.usage_logs (request_id, tracking_key, user_id, ip_address, month, tool_id, ai_pages, operations, page_count, feature_type, status)
    values (p_request_id, p_tracking_key, p_user_id, p_ip_address,
      to_char(
        date_trunc('day', now() at time zone 'Africa/Johannesburg')
          - ((extract(isodow from (now() at time zone 'Africa/Johannesburg'))::int - 1) || ' days')::interval,
        'YYYY-MM-DD'
      ),
      p_tool_id, p_ai_pages, p_operations, p_page_count, case when p_ai_pages > 0 then 'ai' else 'local' end, 'PENDING');
  end if;
  return query select v_result.allowed, v_result.reason, v_result.plan, v_result.ai_pages_used,
    v_result.ai_pages_limit, v_result.tool_used, v_result.tool_limit, v_result.global_used,
    v_result.global_cap, v_result.next_reset;
end;
$$;

revoke all on function public.reserve_usage(uuid, text, text, text, text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.reserve_usage(uuid, text, text, text, text, integer, integer, integer) to service_role;
