/**
 * Plan C Task C2 — one warm light palette, and the shared shell that paints with it.
 *
 * The community design is a single light theme; the owner approved it as mockups on 2026-12-03 and the
 * exact hexes plus their measured contrast are recorded in
 * `docs/superpowers/plans/notes/C-discovery.md` ("C1: the mockups…"). This file is the gate on that
 * approval: the token values, the floors they clear, the borders every control draws, and the
 * destinations the nav and footer hand out.
 *
 * The transitional bridge that used to neutralise the dark design's leftover paint has been deleted: every
 * shipped page now paints with tokens, so the assertions below cover the whole stylesheet instead of the
 * part of it above a marker.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { contrast } from './helpers/contrast';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = join(ROOT, 'site');
const ASSETS = join(SITE, 'assets');

const css = readFileSync(join(ASSETS, 'site.css'), 'utf8');
const tw = readFileSync(join(ASSETS, 'tw.js'), 'utf8');
const shell = readFileSync(join(ASSETS, 'site.js'), 'utf8');

/** The approved palette, by name. Changing a value here is a design decision, not a refactor. */
const TOKENS = {
  '--bg': '#FFFFFF',
  '--surface': '#FFFFFF',
  '--ink': '#17202A',
  '--muted': '#5E6B73',
  '--line': '#E7E1D8',
  '--line-strong': '#8A8178',
  '--accent': '#C43C2C',
  '--accent-hover': '#A82F23',
  '--credit': '#17713E',
  '--tint-coral': '#FBE7E2',
  '--tint-amber': '#FCEFD6',
  '--tint-sky': '#E2EEF9',
  '--tint-mint': '#DFF2E6',
  '--tint-lavender': '#E9E6F8',
  '--tint-teal': '#DAEFEF',
  '--mark-amber': '#A8630B',
  '--mark-sky': '#1F5FA8',
  '--mark-lavender': '#5B44B8',
  '--mark-teal': '#0F6E74',
} as const;

/** The six icon marks approved with their tints in C-discovery; coral and mint are --accent and --credit. */
const MARKS = ['#C43C2C', '#A8630B', '#1F5FA8', '#17713E', '#5B44B8', '#0F6E74'] as const;
const APPROVED_COLOURS = [...Object.values(TOKENS), ...MARKS].map((h) => h.toUpperCase());

/** The body of the `:root` rule — the one place a colour value may be written down. */
function rootRule(): string {
  const blocks = [...css.matchAll(/:root\s*\{([^{}]*)\}/g)];
  expect(blocks.length, 'site.css must have exactly one :root token block').toBe(1);
  return blocks[0][1];
}

/**
 * The whole stylesheet. The transitional bridge is gone, so there is no marker left to scope the palette
 * bans away from — anything that would have been hidden behind it is now a failure.
 */
function designSystemCss(): string {
  expect(css, 'site.css still carries the transitional bridge').not.toContain('TRANSITIONAL PAGE PAINT');
  return css;
}

/** Every top-level `selector { body }` pair in a stylesheet, with comments and line breaks normalised away. */
function rules(text: string): Array<{ selector: string; body: string }> {
  const bare = text.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selector: m[1].replace(/\s+/g, ' ').trim(),
    body: m[2],
  }));
}

/** The rules that draw a border for `selector`, so the test can talk about borders, not formatting. */
function borderDeclarations(selector: string): string[] {
  const hits = rules(css)
    .filter((r) =>
      r.selector.split(',').some((s) => s.replace(/:not\([^()]*\)/g, '').trim() === selector),
    )
    .map((r) => (r.body.match(/border[^;]*;/g) ?? []).join(' '))
    .filter((b) => b.length > 0);
  expect(hits.length, `site.css has no bordered rule for "${selector}"`).toBeGreaterThan(0);
  return hits;
}

/** Shipped HTML: the hand-written pages and the generated tool pages. */
function siteHtml(): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(SITE, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.html')) files.push(join(SITE, entry.name));
    if (entry.isDirectory()) {
      for (const child of readdirSync(join(SITE, entry.name))) {
        if (child.endsWith('.html')) files.push(join(SITE, entry.name, child));
      }
    }
  }
  return files.sort();
}

/** Shared design-system source: every stylesheet and script the pages load. */
function designSystemFiles(): string[] {
  return readdirSync(ASSETS)
    .filter((f) => /\.(css|js)$/.test(f))
    .map((f) => join(ASSETS, f))
    .sort();
}

/** Boot the real `site.js` and hand back the chrome it mounted. */
function chrome(page = 'home') {
  const dom = new JSDOM(
    `<body data-page="${page}"><div id="nav-root"></div><div id="footer-root"></div></body>`,
    { url: 'https://prismfilehero.com/', runScripts: 'outside-only' },
  );
  const w = dom.window as any;
  w.matchMedia = () => ({ matches: false });
  Object.defineProperty(w.document, 'readyState', { value: 'complete', configurable: true });
  w.PRISM = { ALL: [], TOOLS: [], FINANCIAL: [] };
  w.eval(shell);
  const anchors = (sel: string) =>
    [...(w.document.querySelectorAll(sel) as HTMLElement[])].map((a) => ({
      label: (a.textContent || '').trim(),
      href: a.getAttribute('href'),
    }));
  return {
    nav: anchors('#nav-root a.nav-link'),
    navAll: anchors('#nav-root a'),
    drawer: anchors('#nav-root a.nav-drawer-link'),
    footer: anchors('#footer-root a'),
    pill: w.document.querySelector('#nav-root nav') as HTMLElement,
    text: [...anchors('#nav-root a'), ...anchors('#footer-root a')].map((l) => l.label).join(' | '),
    close: () => w.close(),
  };
}

describe('the community palette', () => {
  it('states every approved token, exactly, in one :root block', () => {
    const root = rootRule();
    for (const [token, value] of Object.entries(TOKENS)) {
      expect(root, `${token} is not ${value}`).toContain(`${token}:${value}`);
    }
  });

  it('declares itself a light theme', () => {
    expect(rootRule()).toContain('color-scheme:light');
  });

  it('supports black dark mode for OS dark mode and Dark Reader', () => {
    expect(css).toMatch(/@media\s*\(prefers-color-scheme:\s*dark\)/);
    expect(css).toMatch(/@media\s*\(prefers-color-scheme:\s*dark\)\{[\s\S]*--bg:\s*#000000/i);
    expect(css).toMatch(/html\[data-darkreader-scheme="dark"\]\{[\s\S]*--bg:\s*#000000/i);
    for (const file of siteHtml()) {
      const text = readFileSync(file, 'utf8');
      expect(text, `${file} lacks the light/dark color-scheme meta`).toContain(
        '<meta name="color-scheme" content="light dark">',
      );
      expect(text, `${file} locks Dark Reader out`).not.toContain('<meta name="darkreader-lock">');
      expect(text, `${file} lacks the Dark Reader style neutralizer`).toContain('style.darkreader');
      expect(text, `${file} lacks a dark browser chrome colour`).toContain(
        '<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">',
      );
    }
  });

  it('keeps the black dark-mode palette above the contrast floors', () => {
    const dark = {
      '--bg': '#000000',
      '--surface': '#111214',
      '--ink': '#F5F2EC',
      '--muted': '#B8B4AC',
      '--line-strong': '#8E8880',
      '--accent': '#FF7A66',
      '--accent-hover': '#FF9888',
      '--on-accent': '#000000',
      '--credit': '#42D18A',
      '--tint-coral': '#3A1E1A',
      '--tint-amber': '#382C18',
      '--tint-sky': '#152A40',
      '--tint-mint': '#123326',
      '--tint-lavender': '#241E3D',
      '--tint-teal': '#103336',
      '--mark-amber': '#FFC266',
      '--mark-sky': '#8AB4F8',
      '--mark-lavender': '#C4A7FF',
      '--mark-teal': '#6EE7E7',
    } as const;
    for (const [token, value] of Object.entries(dark)) {
      expect(css.toLowerCase(), `dark mode does not declare ${token}:${value}`).toContain(
        `${token}:${value.toLowerCase()}`,
      );
    }
    for (const pair of [
      ['--ink', '--bg'], ['--muted', '--bg'], ['--muted', '--surface'],
      ['--on-accent', '--accent'], ['--on-accent', '--accent-hover'],
      ['--accent-hover', '--tint-coral'], ['--muted', '--tint-coral'],
    ] as const) {
      const ratio = contrast(dark[pair[0]], dark[pair[1]]);
      expect(ratio, `dark ${pair[0]} on ${pair[1]} is ${ratio.toFixed(2)}:1, needs 4.5:1`).toBeGreaterThanOrEqual(4.5);
    }
    for (const pair of [
      ['--line-strong', '--bg'], ['--line-strong', '--surface'],
      ['--accent', '--tint-coral'], ['--mark-amber', '--tint-amber'],
      ['--mark-sky', '--tint-sky'], ['--credit', '--tint-mint'],
      ['--mark-lavender', '--tint-lavender'], ['--mark-teal', '--tint-teal'],
    ] as const) {
      const ratio = contrast(dark[pair[0]], dark[pair[1]]);
      expect(ratio, `dark ${pair[0]} on ${pair[1]} is ${ratio.toFixed(2)}:1, needs 3:1`).toBeGreaterThanOrEqual(3);
    }
  });

  it('paints no gradients and no dark ground into the design system', () => {
    const head = designSystemCss();
    expect(head, 'the token block paints a gradient').not.toMatch(/gradient\s*\(/);
    expect(head.toLowerCase(), 'the token block still carries the dark ground').not.toContain('#0b0f16');
    for (const file of designSystemFiles()) {
      if (file.endsWith('site.css')) continue;
      const text = readFileSync(file, 'utf8');
      expect(text, `${file} paints a gradient`).not.toMatch(/gradient\s*\(/);
      expect(text.toLowerCase(), `${file} still carries the dark ground`).not.toContain('#0b0f16');
    }
  });

  it('has no transitional bridge left, and no alias group left for it to need', () => {
    expect(css, 'the transitional bridge is still in site.css').not.toContain('TRANSITIONAL PAGE PAINT');
    expect(css, 'a dark ground the bridge used to neutralise is still in the stylesheet').not.toMatch(/#0b0f16/i);
    expect(css, 'a gradient the bridge used to neutralise is still in the stylesheet').not.toMatch(/gradient\s*\(/);
    expect(css, 'the slab/nav alias group the bridge painted with is still declared').not.toMatch(/--slab|--nav-/);
    expect(shell, 'site.js still paints the shell with a retired alias').not.toMatch(/--slab|--nav-/);
  });

  it('clears the contrast floors the mockups were approved on', () => {
    const white = TOKENS['--surface'];
    for (const pair of [
      ['--ink', '--bg'],
      ['--muted', '--bg'],
      ['--muted', '--surface'],
      ['--surface', '--accent'],
      ['--surface', '--accent-hover'],
    ] as const) {
      const ratio = contrast(TOKENS[pair[0]], TOKENS[pair[1]]);
      expect(ratio, `${pair[0]} on ${pair[1]} is ${ratio.toFixed(2)}:1, needs 4.5:1`).toBeGreaterThanOrEqual(4.5);
    }
    for (const pair of [
      ['--line-strong', '--bg'],
      ['--line-strong', '--surface'],
    ] as const) {
      const ratio = contrast(TOKENS[pair[0]], TOKENS[pair[1]]);
      expect(ratio, `${pair[0]} on ${pair[1]} is ${ratio.toFixed(2)}:1, needs 3:1`).toBeGreaterThanOrEqual(3);
    }
    // each chapter's icon chip paints its mark on its tint: that is non-text, so the floor is 3:1, and the
    // pair is checked rather than assumed because two of the six marks clear 4.5 and four do not
    const tints: Array<[keyof typeof TOKENS, keyof typeof TOKENS]> = [
      ['--accent', '--tint-coral'],
      ['--mark-amber', '--tint-amber'],
      ['--mark-sky', '--tint-sky'],
      ['--credit', '--tint-mint'],
      ['--mark-lavender', '--tint-lavender'],
      ['--mark-teal', '--tint-teal'],
    ];
    for (const [mark, tint] of tints) {
      const ratio = contrast(TOKENS[mark], TOKENS[tint]);
      expect(ratio, `${mark} on ${tint} is ${ratio.toFixed(2)}:1, needs 3:1 for an icon`).toBeGreaterThanOrEqual(3);
    }
    // the tool page's error card: coral text and a muted hint on the coral tint
    for (const pair of [
      ['--accent-hover', '--tint-coral'],
      ['--muted', '--tint-coral'],
    ] as const) {
      const ratio = contrast(TOKENS[pair[0]], TOKENS[pair[1]]);
      expect(ratio, `${pair[0]} on ${pair[1]} is ${ratio.toFixed(2)}:1, needs 4.5:1 for text`).toBeGreaterThanOrEqual(4.5);
    }
    expect(white).toBe('#FFFFFF');
  });
});

describe('the controls', () => {
  it('draws every border a visitor has to find from --line-strong', () => {
    // `input` is what gives the homepage search box (C4) its edge, and `.tool-drop` is the uploader the
    // tool pages hand over to in C6; the demo's `.drop-frame` left with the demo window in C4
    for (const selector of ['input', 'select', '.tool-drop']) {
      for (const border of borderDeclarations(selector)) {
        expect(border, `${selector} borders with something weaker than --line-strong`).toContain(
          'var(--line-strong)',
        );
      }
    }
  });
});

describe('the Tailwind aliases', () => {
  it('point at tokens that exist', () => {
    const root = rootRule();
    const aliases = [...tw.matchAll(/(\w+)\s*:\s*'var\((--[a-z-]+)\)'/g)];
    expect(aliases.length, 'tw.js maps no colour alias onto a token').toBeGreaterThan(5);
    for (const [, name, token] of aliases) {
      expect(root, `tw.js still points ${name} at the removed ${token}`).toContain(token);
    }
  });

  it('keeps Outfit for display and Geist for body', () => {
    expect(tw).toMatch(/display:\s*\[\s*'Outfit'/);
    expect(tw).toMatch(/body:\s*\[\s*'Geist'/);
  });
});

describe('the shared shell', () => {
  it('paints with tokens, never with a colour of its own', () => {
    for (const [name, text] of [['site.js', shell], ['tw.js', tw]] as const) {
      const hexes = text.match(/#[0-9a-f]{3,8}\b/gi) ?? [];
      expect(hexes, `${name} hard-codes ${hexes.join(', ')} instead of naming a token`).toEqual([]);
    }
  });

  it('hands out the community destinations, extensionless', () => {
    const c = chrome('home');
    const wordmark = c.navAll.find((l) => l.label === 'Prism File Hero');
    expect(wordmark?.href, 'the wordmark must link home').toBe('/');
    expect(c.nav).toEqual([
      { label: 'Accounting tools', href: '/financial' },
      { label: 'All tools', href: '/#tools' },
      { label: 'Donate', href: '/donate' },
    ]);
    expect(c.drawer.map((l) => l.href), 'the drawer hides a destination the bar does not show').toEqual(
      c.nav.map((l) => l.href),
    );
    c.close();
  });

  it('sells nothing, in either the nav or the footer', () => {
    const c = chrome('home');
    // "Accounting tools" is a nav and footer destination, so the account ban has to be a whole word.
    for (const banned of [/Pricing/, /\bAccount\b/, /\bPro\b/, /Upgrade/, /Sign in/, /Plans/]) {
      expect(banned.test(c.text), `the shell still matches ${banned}`).toBe(false);
    }
    expect(c.footer.some((l) => l.href.startsWith('/legal')), 'the footer lost the legal page').toBe(true);
    c.close();
  });
});

describe('the brand assets', () => {
  const BRAND = join(ASSETS, 'img', 'brand');
  const svg = readFileSync(join(BRAND, 'favicon.svg'), 'utf8');
  const manifest = JSON.parse(readFileSync(join(ASSETS, 'site.webmanifest'), 'utf8')) as {
    id: string;
    start_url: string;
    scope: string;
    display: string;
    theme_color: string;
    background_color: string;
    icons: { src: string; sizes: string; purpose?: string }[];
  };

  it('ships the 16px stacked-card favicon mark and master logo', () => {
    expect(svg).toMatch(/<title[^>]*>[^<]*favicon[^<]*<\/title>/i);
    expect(svg).toMatch(/<text[^>]*>PFH<\/text>/i);
    expect(svg).toMatch(/#FF3130/i);
    expect(svg).toMatch(/#01BF63/i);
    expect(svg).toMatch(/#004AAC/i);
    expect(existsSync(join(BRAND, 'logo.png')), 'the master logo source is missing').toBe(true);
  });

  it('rebuilds every icon family from the master logo', () => {
    for (const name of [
      'logo.png', 'favicon.svg', 'favicon.ico', 'favicon-16x16.png', 'favicon-32x32.png',
      'apple-touch-icon.png', 'icon-192.png', 'icon-512.png',
    ]) {
      expect(existsSync(join(BRAND, name)), `${name} is missing`).toBe(true);
    }
  });

  it('declares the community colours to the platform', () => {
    expect(manifest.theme_color.toUpperCase(), 'the manifest still declares the dark ground').toBe(
      TOKENS['--accent'],
    );
    expect(manifest.background_color.toUpperCase()).toBe(TOKENS['--bg']);
  });

  it('declares a root-scoped installable app with root-relative icons', () => {
    expect(manifest.id).toBe('/');
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    const sizes = manifest.icons.map((i) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    for (const icon of manifest.icons) {
      expect(icon.src, 'icon paths must resolve from the manifest at /assets/site.webmanifest').toMatch(
        /^\/assets\/img\/brand\//,
      );
    }
  });

  it('ships every icon and card the pages and the manifest point at', () => {
    // feature pages live a directory deeper and point at the absolute origin, so a reference resolves
    // three ways: relative to the page, root-absolute, or a full https://prismfilehero.com URL
    const onDisk = (from: string, ref: string) => {
      const clean = ref.split(/[?#]/)[0];
      if (/^https?:\/\//.test(clean)) {
        const url = new URL(clean);
        expect(url.hostname, `${ref} points a brand asset at another host`).toBe('prismfilehero.com');
        return join(SITE, url.pathname.replace(/^\/+/, ''));
      }
      return clean.startsWith('/') ? join(SITE, clean.replace(/^\/+/, '')) : resolve(dirname(from), clean);
    };
    const referenced = new Set<string>(manifest.icons.map((i) => join(SITE, i.src.replace(/^\/+/, ''))));
    for (const file of siteHtml()) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/<link\b[^>]*>/g)) {
        if (!/rel="(?:icon|apple-touch-icon)"/.test(m[0])) continue;
        const href = /href="([^"]+)"/.exec(m[0])?.[1];
        if (href) referenced.add(onDisk(file, href));
      }
      for (const m of text.matchAll(/<meta\b[^>]*>/g)) {
        if (!/property="og:image"/.test(m[0])) continue;
        const content = /content="([^"]+)"/.exec(m[0])?.[1];
        if (content) referenced.add(onDisk(file, content));
      }
    }
    expect(referenced.size, 'nothing is referenced, so this test would prove nothing').toBeGreaterThanOrEqual(6);
    for (const path of [...referenced].sort()) {
      expect(existsSync(path), `${relative(SITE, path)} is referenced but not on disk`).toBe(true);
    }
  });
});

describe('the nav pill keeps a background an older engine can still paint', () => {
  // `color-mix()` is the token-faithful way to say "the page ground at 92%", but an engine that does not
  // implement it discards the whole declaration and the pill would paint with no background at all. The
  // fallback has to sit in the same rule, immediately before the declaration it backs up, and it has to be
  // in a class: an inline style would outrank it and the fallback would never be reached.
  const rule = rules(css).find((r) => r.selector.split(',').some((s) => s.trim() === '.nav-pill'));

  it('declares the rgba() fallback immediately before the color-mix() background', () => {
    expect(rule, 'site.css has no .nav-pill rule, so the pill has nowhere to declare a fallback').toBeTruthy();
    const body = rule!.body;
    const fallback = /background:\s*rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*\.92\s*\)\s*;/.exec(body);
    const mix = /background:\s*color-mix\(/.exec(body);
    expect(fallback, 'the .nav-pill rule declares no rgba(255,255,255,.92) fallback').toBeTruthy();
    expect(mix, 'the .nav-pill rule declares no color-mix() background').toBeTruthy();
    const between = body.slice(fallback!.index + fallback![0].length, mix!.index);
    expect(
      between,
      `something stands between the fallback and the color-mix() it backs up: "${between.trim()}"`,
    ).toMatch(/^\s*$/);
    expect(fallback!.index, 'the fallback must come first, or it never applies').toBeLessThan(mix!.index);
  });

  it('is painted by that class, not by an inline style the fallback could never outrank', () => {
    const c = chrome('home');
    expect(c.pill, 'the shell mounted no nav').toBeTruthy();
    expect(c.pill.classList.contains('nav-pill'), 'the nav does not carry .nav-pill').toBe(true);
    expect(c.pill.getAttribute('style'), 'the pill is still painted inline, which would beat the fallback').toBeNull();
    c.close();
  });
});

describe('a disabled call to action looks disabled', () => {
  // The Donate button is a `.home-cta` that spends most of the flow disabled (while an order is open and
  // while the page is leaving for PayPal). Without a disabled style it is painted as live the whole time,
  // which is a claim the page cannot honour. The affordance is opacity + cursor only: the contrast the
  // enabled button passes must not be touched, so the rule declares no colour of any kind.
  const rule = rules(css).find((r) => r.selector.split(',').some((s) => s.trim() === '.home-cta:disabled'));

  it('fades it and turns the cursor away, without painting anything', () => {
    expect(rule, 'site.css has no .home-cta:disabled rule, so the Donate button looks live while it is dead').toBeTruthy();
    const opacity = /opacity:\s*([\d.]+)/.exec(rule!.body);
    expect(opacity, 'the disabled state must fade the control').toBeTruthy();
    expect(parseFloat(opacity![1]), 'opacity must be visibly less than 1').toBeLessThan(1);
    expect(rule!.body, 'the cursor must say the control is not clickable').toMatch(/cursor:\s*not-allowed/);
    expect(rule!.body, 'the disabled state may not declare colour, background or border paint').not.toMatch(
      /(^|;)\s*(color|background|border)\s*:/,
    );
  });
});
