/**
 * Plan B / Task B4 — the React app stops knowing about accounts, plans, and quotas.
 *
 * Before this task the app asked Clerk who was signed in, asked the Worker whether the run was
 * authorised, truncated the page budget for free plans, and told PostHog which plan each visitor held.
 * The product is free now, so none of that may survive in the client: a browser bundle is a published
 * document, and a bundle that still imports Clerk proves nothing about a product that has no accounts.
 *
 * Two kinds of assertion appear here and the test names say which is which. Source-scan cases are the
 * failing-first half (they are RED until Step 3 deletes the files). Behavioural cases are regression
 * guards for the shape the free app must keep — a local handler that runs without the network, a store
 * with no identity keys, analytics that cannot name a plan.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MobileBottomNav } from '../src/components/mobile/MobileBottomNav';
import HeaderMegaMenu from '../src/components/navigation/HeaderMegaMenu';
import { getToolById } from '../src/registry/toolRegistry';
import { analytics } from '../src/services/analyticsService';
import { useAppStore } from '../src/store/appStore';
import { createTextPdf } from '../services/pdfService';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');

function tsFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) tsFiles(full, out);
    else if (/\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

/** Everything the client bundle can reach: the two entry modules plus all of `src`. */
const appFiles = [join(ROOT, 'index.tsx'), join(ROOT, 'App.tsx'), ...tsFiles(SRC)];
const rel = (p: string) => p.replace(`${ROOT}/`, '');

const BANNED_TOKENS = [
  '@clerk',
  '@supabase',
  'ClerkProvider',
  'useAuth',
  'requiresAuth',
  'Upgrade',
  'Quota',
  'PricingPreview',
];

describe('app source no longer mentions accounts, plans, or quotas', () => {
  it.each(BANNED_TOKENS)('scanning every app file finds no %s', (token) => {
    const hits = appFiles
      .filter((file) => readFileSync(file, 'utf8').includes(token))
      .map(rel);
    expect(hits).toEqual([]);
  });

  it('the retired paid services and components are gone from disk', () => {
    const retired = [
      'services/usageTrackingService.ts',
      'services/executionPolicy.ts',
      'services/usageConfig.ts',
      'services/billingService.ts',
      'services/edgeEnforcement.ts',
      'services/authService.ts',
      'services/historyService.ts',
      'src/components/AccountPanel.tsx',
      'src/components/CheckoutStatus.tsx',
      'src/components/AuthModal.tsx',
      'src/components/UpgradeModal.tsx',
      'src/components/QuotaExceededModal.tsx',
      'src/components/UsageBadge.tsx',
      'src/components/home/PricingPreview.tsx',
      'src/components/PublicAdNotice.tsx',
      'src/components/HistoryDashboard.tsx',
    ];
    expect(retired.filter((p) => existsSync(join(ROOT, p)))).toEqual([]);
  });

  it('no app file imports an endpoint or service that gated paid usage', () => {
    const retiredImports = [
      'edgeEnforcement',
      'executionPolicy',
      'usageTrackingService',
      'usageConfig',
      'billingService',
      'authService',
      'historyService',
      '/api/execute',
    ];
    const hits = appFiles.flatMap((file) =>
      retiredImports
        .filter((name) => readFileSync(file, 'utf8').includes(name))
        .map((name) => `${rel(file)} -> ${name}`),
    );
    expect(hits).toEqual([]);
  });

  it('the registry no longer carries an auth flag on any tool', async () => {
    const { TOOL_REGISTRY } = await import('../src/registry/toolRegistry');
    expect(TOOL_REGISTRY.filter((t) => 'requiresAuth' in t)).toEqual([]);
  });
});

describe('store holds no identity or entitlement state', () => {
  afterEach(() => {
    useAppStore.setState({ selectedTool: null, isProcessing: false });
  });

  it('initial state has no plan, user, quota, usage, or isPremium keys', () => {
    const keys = Object.keys(useAppStore.getState());
    const banned = ['plan', 'user', 'quota', 'usage', 'isPremium'];
    expect(keys.filter((k) => banned.includes(k))).toEqual([]);
  });

  it('initial state has no modal flags for components that no longer exist', () => {
    const keys = Object.keys(useAppStore.getState());
    const banned = ['showAuthModal', 'authModalMode', 'showUpgradeCTA', 'showHistory'];
    expect(keys.filter((k) => banned.includes(k))).toEqual([]);
  });

  it('the tool state a free run needs is still there', () => {
    const s = useAppStore.getState();
    expect('selectedTool' in s).toBe(true);
    expect('batch' in s).toBe(true);
    expect('isProcessing' in s).toBe(true);
    expect('toolOptions' in s).toBe(true);
  });
});

describe('a local tool runs with no authorisation round-trip', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('merging a PDF never calls /api/execute or /api/usage', async () => {
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) =>
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchSpy);

    const blob = await createTextPdf('Page one of the free product.', 'Anonymous');
    const file = new File([blob], 'page.pdf', { type: 'application/pdf' });
    const tool = getToolById('merge');
    expect(tool).toBeDefined();

    const result = await tool!.handler({ files: [file], options: {} });
    expect(result.blob).toBeInstanceOf(Blob);

    const urls = fetchSpy.mock.calls.map(([input]) => String(input));
    expect(urls.filter((u) => u.includes('/api/execute') || u.includes('/api/usage'))).toEqual([]);
  });
});

describe('analytics stop describing people by plan', () => {
  it('the analytics module has no identify call and no plan property', () => {
    const source = readFileSync(join(SRC, 'services', 'analyticsService.ts'), 'utf8');
    expect(source.includes('identify(')).toBe(false);
    expect(source.includes('plan')).toBe(false);
    expect(source.includes('is_premium')).toBe(false);
    expect(source.includes('paywall')).toBe(false);
    expect(source.includes('upgrade_clicked')).toBe(false);
  });

  it('execution tracking takes the tool id and nothing else', () => {
    expect('identifyUser' in analytics).toBe(false);
    expect('trackPaywallHit' in analytics).toBe(false);
    expect('trackUpgradeClicked' in analytics).toBe(false);
    expect(analytics.trackExecutionStarted.length).toBe(1);
  });
});

describe('navigation offers tools, not accounts', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it('HeaderMegaMenu renders no Pro, Pricing, or Account destination', () => {
    const onNavigatePricing = vi.fn();
    render(<HeaderMegaMenu onSelectTool={vi.fn()} onNavigatePricing={onNavigatePricing} />);
    expect(screen.queryByRole('button', { name: /pricing/i })).toBeNull();
    expect(screen.queryByText(/pricing/i)).toBeNull();
    expect(screen.queryByText(/\bpro\b/i)).toBeNull();
    expect(screen.queryByText(/upgrade/i)).toBeNull();
    expect(screen.queryByText(/sign in/i)).toBeNull();
    expect(screen.queryByText(/account/i)).toBeNull();
  });

  it('HeaderMegaMenu still opens the tools menu and selects a tool', () => {
    const onSelectTool = vi.fn();
    render(<HeaderMegaMenu onSelectTool={onSelectTool} onNavigatePricing={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /tools/i }));
    expect(screen.getByText('Organize')).toBeDefined();
    expect(screen.getByRole('link', { name: /all \d+ tools/i }).getAttribute('href')).toBe('/tools.html');
    fireEvent.click(screen.getByText('Merge PDF'));
    expect(onSelectTool).toHaveBeenCalledWith('merge');
  });

  it('MobileBottomNav renders no History or Account tab', () => {
    render(<MobileBottomNav />);
    expect(screen.queryByRole('button', { name: /history/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /account/i })).toBeNull();
    expect(screen.queryByText(/sign in/i)).toBeNull();
  });

  it('MobileBottomNav still navigates to the tools list', () => {
    useAppStore.setState({ selectedTool: 'merge' });
    render(<MobileBottomNav />);
    fireEvent.click(screen.getByText('Tools'));
    expect(useAppStore.getState().selectedTool).toBeNull();
  });
});
