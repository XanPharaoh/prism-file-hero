/**
 * Plan C Task C6 — every tool page puts the uploader first and tells a search engine what it is.
 *
 * The generator (`site/tools/generate-features.mjs`) is the only thing that writes these pages, so this test
 * runs it into a temporary directory and reads what it produced. Nothing here hand-edits a feature page: the
 * template is the source of truth, and the contract is the spec's tool-page order plus the SEO rules.
 *
 * Canonical URLs, og:url and related links are extensionless because Cloudflare Pages answers `/x.html` with
 * a 308 to `/x` — recorded in C-discovery and in the plan's ledger before this task started.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GENERATOR = join(ROOT, 'site', 'tools', 'generate-features.mjs');
const TOOL_JS = readFileSync(join(ROOT, 'site', 'assets', 'tool.js'), 'utf8');
const ORIGIN = 'https://prismfilehero.com';

const PRISM: {
  ALL: Array<{ slug: string; name: string; group: string; tag: string; lede: string; how: string[]; runs: string[]; related?: string[]; seoTitle: string; seoDescription: string }>;
  bySlug: (s: string) => { slug: string; name: string; group: string } | null;
} = (() => {
  const scope: any = {};
  new Function('window', readFileSync(join(ROOT, 'site', 'assets', 'features.data.js'), 'utf8'))(scope);
  return scope.PRISM;
})();

const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

let outDir = '';
let pages: Record<string, string> = {};

beforeAll(() => {
  outDir = mkdtempSync(join(tmpdir(), 'prism-c6-'));
  execFileSync(process.execPath, [GENERATOR], { cwd: ROOT, env: { ...process.env, PRISM_FEATURE_OUT: outDir } });
  for (const name of readdirSync(outDir)) {
    if (name.endsWith('.html')) pages[name.replace(/\.html$/, '')] = readFileSync(join(outDir, name), 'utf8');
  }
});

afterAll(() => {
  if (outDir) rmSync(outDir, { recursive: true, force: true });
});

describe('the generated tool pages', () => {
  it('writes exactly one page per catalogue entry', () => {
    expect(Object.keys(pages).sort()).toEqual(PRISM.ALL.map((t) => t.slug).sort());
  });

  it('opens with the tool name as the only h1', () => {
    for (const t of PRISM.ALL) {
      const html = pages[t.slug];
      const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
      expect(h1, `${t.slug} has no h1`).toBeTruthy();
      expect(unescape((h1![1] || '').replace(/<[^>]*>/g, '').trim()), `${t.slug} h1 is not the shipped name`).toBe(t.name);
      expect([...html.matchAll(/<h1\b/gi)].length, `${t.slug} has more than one h1`).toBe(1);
    }
  });

  it('carries no retired vocabulary in the template or the pages it writes', () => {
    // The AI tools are gone and every entry runs in the browser, so the "AI Labs" family blurb and the
    // Desktop/Android run labels describe products this one does not have. Nothing renders them — which
    // is exactly why nothing noticed they were still in the generator.
    const src = readFileSync(GENERATOR, 'utf8');
    expect(src, 'the generator still knows the AI family').not.toMatch(/AI Labs/);
    expect(src, 'the generator still knows desktop/android run labels').not.toMatch(/desktop\s*:|android\s*:/i);
    for (const t of PRISM.ALL) expect(t.runs, `${t.slug} is not a browser tool`).toEqual(['browser']);
    for (const [slug, html] of Object.entries(pages)) {
      expect(html, `${slug} still names the AI family`).not.toMatch(/AI Labs/);
      expect(html, `${slug} still offers a Desktop/Android run chip`).not.toMatch(/>(Desktop|Android)</);
    }
  });

  it('puts the uploader before every explanation', () => {
    for (const t of PRISM.ALL) {
      const html = pages[t.slug];
      const mount = html.indexOf('id="tool-mount"');
      const how = html.indexOf('How it works');
      expect(mount, `${t.slug} lost #tool-mount`).toBeGreaterThan(-1);
      expect(how, `${t.slug} lost its explainer`).toBeGreaterThan(-1);
      expect(mount, `${t.slug} explains before it lets you work`).toBeLessThan(how);
      expect(html.indexOf('<h1'), `${t.slug} has no h1 above the mount`).toBeLessThan(mount);
    }
  });

  it('states an extensionless canonical and absolute social URLs', () => {
    for (const t of PRISM.ALL) {
      const html = pages[t.slug];
      expect(html).toContain(`<link rel="canonical" href="${ORIGIN}/features/${t.slug}">`);
      for (const prop of ['og:url', 'og:image', 'twitter:image']) {
        const hit = new RegExp(`<(?:meta|property)[^>]*(?:property|name)="${prop}"\\s+content="([^"]+)"`).exec(html);
        expect(hit, `${t.slug} has no ${prop}`).toBeTruthy();
        const value = hit![1];
        expect(value.startsWith(`${ORIGIN}/`), `${t.slug} ${prop} is not absolute: ${value}`).toBe(true);
        expect(value, `${t.slug} ${prop} still carries a .html`).not.toMatch(/\.html$/);
      }
    }
  });

  it('uses the copy data for the title and description', () => {
    for (const t of PRISM.ALL) {
      const html = pages[t.slug];
      const title = /<title>([\s\S]*?)<\/title>/i.exec(html)![1];
      expect(unescape(title), `${t.slug} title is not seoTitle`).toBe(t.seoTitle);
      const desc = /<meta name="description" content="([^"]*)"/.exec(html)![1];
      expect(unescape(desc), `${t.slug} description is not seoDescription`).toBe(t.seoDescription);
      expect(/<meta name="theme-color" content="#C43C2C"/.test(html), `${t.slug} still paints a dark theme-color`).toBe(true);
    }
  });

  it('carries a BreadcrumbList whose last crumb is the page itself', () => {
    for (const t of PRISM.ALL) {
      const html = pages[t.slug];
      const raw = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
      expect(raw, `${t.slug} has no JSON-LD`).toBeTruthy();
      expect(raw![1], `${t.slug} leaks an unescaped tag into its JSON-LD`).not.toMatch(/</);
      const data = JSON.parse(raw![1].replace(/\\u003c/g, '<'));
      expect(data['@type']).toBe('BreadcrumbList');
      const items = data.itemListElement.map((i: any) => i.name);
      expect(items[items.length - 1], `${t.slug} breadcrumb must end at the h1`).toBe(t.name);
      for (const item of data.itemListElement) expect(String(item.item).startsWith(`${ORIGIN}/`)).toBe(true);
      expect(data.itemListElement.some((i: any) => /\.html$/.test(String(i.item))), `${t.slug} breadcrumb points at a .html`).toBe(false);
    }
  });

  it('declares itself a website, not an article', () => {
    for (const [slug, html] of Object.entries(pages)) {
      expect(html, `${slug} still declares og:type article`).toContain('<meta property="og:type" content="website">');
      expect(html, `${slug} still says article anywhere in its head`).not.toMatch(/content="article"/);
    }
  });

  it('labels the visible breadcrumb with the crumb the JSON-LD names', () => {
    for (const t of PRISM.ALL) {
      const html = pages[t.slug];
      const raw = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)!;
      const data = JSON.parse(raw[1].replace(/\\u003c/g, '<'));
      const second = data.itemListElement[1].name as string;
      const nav = /<nav aria-label="Breadcrumb"[\s\S]*?<\/nav>/.exec(html);
      expect(nav, `${t.slug} has no visible breadcrumb`).toBeTruthy();
      const labels = [...nav![0].matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map((m) => m[1].trim());
      expect(labels.length, `${t.slug} breadcrumb does not show two crumbs`).toBe(2);
      expect(labels[1], `${t.slug} shows "${labels[1]}" where its JSON-LD says "${second}"`).toBe(second);
    }
  });

  it('carries no dead FAMILY_BLURB map in the generator', () => {
    const src = readFileSync(GENERATOR, 'utf8');
    expect(src, 'the generator still declares a blurb map nothing reads').not.toContain('FAMILY_BLURB');
  });

  it('links related tools that exist and share the group', () => {
    for (const t of PRISM.ALL) {
      const html = pages[t.slug];
      const block = html.slice(html.indexOf('Related tools'));
      const hrefs = [...block.matchAll(/href="\/features\/([a-z0-9-]+)"/g)].map((m) => m[1]);
      // three links when the group can supply them; OCR has two tools, so that group can only offer one
      const inGroup = PRISM.ALL.filter((o) => o.group === t.group).length;
      expect(hrefs.length, `${t.slug} offers no related tool`).toBe(Math.min(3, inGroup - 1));
      for (const slug of hrefs) {
        const other = PRISM.bySlug(slug);
        expect(other, `${t.slug} links a slug with no page: ${slug}`).toBeTruthy();
        expect(other!.group, `${t.slug} links ${slug} outside its group`).toBe(t.group);
        expect(slug, `${t.slug} links itself`).not.toBe(t.slug);
      }
    }
  });

  it('sells nothing and never points a button at its own mount', () => {
    for (const t of PRISM.ALL) {
      const html = pages[t.slug];
      const text = html.replace(/<[^>]*>/g, ' ');
      for (const banned of ['Pro plan', 'Pricing', 'Upgrade', 'Sign in', 'unlimited', 'best', 'rating']) {
        expect(new RegExp(`\\b${banned}\\b`, 'i').test(text), `${t.slug} says "${banned}"`).toBe(false);
      }
      expect(text, `${t.slug} claims an AI feature`).not.toMatch(/\bAI\b/);
      expect(html, `${t.slug} links at #tool-mount`).not.toMatch(/href="#tool-mount"/);
    }
  });

  it('drops the dark-theme furniture from the template', () => {
    for (const t of PRISM.ALL) {
      const html = pages[t.slug];
      expect(html, `${t.slug} paints a gradient`).not.toMatch(/gradient\s*\(/i);
      expect(html.toLowerCase(), `${t.slug} still carries the dark ground`).not.toContain('#0b0f16');
      expect(html, `${t.slug} branches on a colour scheme`).not.toMatch(/prefers-color-scheme|data-theme/);
      expect(html, `${t.slug} still animates a hero entrance`).not.toContain('hero-in');
      expect(html, `${t.slug} loads GSAP`).not.toMatch(/gsap|scrolltrigger/i);
    }
  });

  it('keeps the working hooks the uploader needs', () => {
    expect(TOOL_JS).toContain('tool-run');
    expect(TOOL_JS).toContain('tool-result-dl');
    expect(TOOL_JS).toContain('tool-drop');
    for (const t of PRISM.ALL) {
      const html = pages[t.slug];
      expect(html, `${t.slug} does not load the uploader`).toContain('../assets/tool.js?');
      expect(html, `${t.slug} lost its mount id`).toContain('id="tool-mount"');
      expect(html, `${t.slug} lost its data-tool binding`).toContain(`data-tool="${t.slug}"`);
    }
  });

  it('keeps the explainer, the browser-speed note and the run chips', () => {
    for (const t of PRISM.ALL) {
      const html = pages[t.slug];
      for (const line of t.how) {
        expect(html.replace(/<[^>]*>/g, ' '), `${t.slug} dropped a how-it-works line`).toContain(line.slice(0, 40));
      }
      // The privacy claim used to sit here on all 36 pages, and this assertion was what kept it there. The
      // product now states privacy once, on /legal, and says what the visitor gets on a tool page instead.
      expect(html, `${t.slug} lost the browser-speed note`).toContain(
        "Runs right in your browser, so it's fast and there's no upload wait.",
      );
      expect(html, `${t.slug} lost the free badge`).toContain('Runs in your browser');
    }
  });
});

describe('the generator escapes what it writes into an attribute', () => {
  it('writes data-name with the attribute escaper, so a quote in a name cannot break the mount', () => {
    const dir = mkdtempSync(join(tmpdir(), 'prism-c6-attr-'));
    const data = join(dir, 'features.data.js');
    writeFileSync(
      data,
      `globalThis.PRISM = {
        ALL: [{ slug: 'quote-test', name: 'Quote "Test" Tool', tag: 't', lede: 'l', how: ['one'], runs: ['browser'],
                group: 'organize', family: 'Organize', seoTitle: 'Quote "Test" Tool', seoDescription: 'd', related: [] }],
        bySlug: function (s) { return this.ALL.find(function (f) { return f.slug === s; }) || null; },
      };`,
    );
    const out = join(dir, 'out');
    execFileSync(process.execPath, [GENERATOR], {
      cwd: ROOT,
      env: { ...process.env, PRISM_FEATURE_DATA: data, PRISM_FEATURE_OUT: out },
    });
    const html = readFileSync(join(out, 'quote-test.html'), 'utf8');
    expect(html, 'a quote in the tool name broke the data-name attribute').toContain('data-name="Quote &quot;Test&quot; Tool"');
    rmSync(dir, { recursive: true, force: true });
  });
});
