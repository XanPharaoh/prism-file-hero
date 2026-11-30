export interface SupabaseEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}

function authHeaders(env: SupabaseEnv): Record<string, string> {
  return {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
  };
}

/** Returns the effective plan from current allowlisted payment coverage. */
export async function getUserPlan(env: SupabaseEnv, userId: string): Promise<'free' | 'pro' | 'business'> {
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/get_user_entitlement`, {
    method: 'POST',
    headers: authHeaders(env),
    body: JSON.stringify({ p_user_id: userId }),
  });
  if (!response.ok) throw new Error(`getUserPlan failed: ${response.status} ${await response.text()}`);
  const payload = await response.json();
  const row = Array.isArray(payload) ? payload[0] : payload;
  return row?.entitled === true && (row.plan === 'pro' || row.plan === 'business') ? row.plan : 'free';
}

export async function updateUserPlan(
  env: SupabaseEnv,
  userId: string,
  plan: 'free' | 'pro' | 'business',
  paddleCustomerId?: string,
  paddleSubscriptionId?: string,
  status?: string,
): Promise<void> {
  const params = new URLSearchParams({ user_id: `eq.${userId}` });
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/user_plans?${params}`, {
    method: 'PATCH',
    headers: authHeaders(env),
    body: JSON.stringify({
      plan,
      ...(paddleCustomerId && { paddle_customer_id: paddleCustomerId }),
      ...(paddleSubscriptionId && { paddle_subscription_id: paddleSubscriptionId }),
      ...(status && { subscription_status: status }),
      updated_at: new Date().toISOString(),
    }),
  });
  if (!response.ok) throw new Error(`updateUserPlan failed: ${response.status} ${await response.text()}`);
}
