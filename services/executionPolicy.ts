import { isFreeTool } from './usageConfig';

export interface ExecutionPolicyInput {
  toolId: string;
  signedIn: boolean;
  guestTaskCount: number;
  internalDesktop: boolean;
}

export interface ExecutionPolicy {
  allowed: boolean;
  requiresAuth: boolean;
  localOnly: boolean;
  skipServerAuthorization: boolean;
}

export function resolveExecutionPolicy({
  toolId,
  signedIn,
  guestTaskCount,
  internalDesktop,
}: ExecutionPolicyInput): ExecutionPolicy {
  if (internalDesktop) {
    return { allowed: true, requiresAuth: false, localOnly: false, skipServerAuthorization: true };
  }
  if (signedIn) {
    return { allowed: true, requiresAuth: false, localOnly: false, skipServerAuthorization: false };
  }
  if (toolId === 'bank-statement-to-xlsx' && guestTaskCount < 1) {
    return { allowed: true, requiresAuth: false, localOnly: true, skipServerAuthorization: true };
  }
  if (isFreeTool(toolId)) {
    return { allowed: true, requiresAuth: false, localOnly: false, skipServerAuthorization: true };
  }
  return { allowed: false, requiresAuth: true, localOnly: false, skipServerAuthorization: true };
}
