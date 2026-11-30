import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';

const SITE = resolve(process.cwd(), 'site');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent((request.url || '/').split('?')[0]);
    const file = join(SITE, pathname === '/' ? 'index.html' : pathname);
    response.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    response.end(await readFile(file));
  } catch {
    response.writeHead(404);
    response.end('not found');
  }
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const port = server.address().port;
const sitePage = (name) => `http://127.0.0.1:${port}/${name}`;

const fixture = await PDFDocument.create();
fixture.addPage();
const pdfBuffer = Buffer.from(await fixture.save());

function rgb(value) {
  const parts = value.match(/[\d.]+/g)?.map(Number) ?? [];
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function alpha(value) {
  const parts = value.match(/[\d.]+/g)?.map(Number) ?? [];
  return parts.length > 3 ? parts[3] : 1;
}

function over(foreground, background) {
  const fg = rgb(foreground);
  const bg = rgb(background);
  const a = alpha(foreground);
  return fg.map((channel, index) => channel * a + bg[index] * (1 - a));
}

function luminance([r, g, b]) {
  const channels = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(foreground, background) {
  const a = luminance(over(foreground, background));
  const b = luminance(rgb(background));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const browser = await chromium.launch();
try {
  for (const theme of ['light', 'os-dark', 'explicit-dark']) {
    const page = await browser.newPage();
    await page.emulateMedia({ colorScheme: theme === 'os-dark' ? 'dark' : 'light' });
    await page.goto(sitePage('index.html'));
    if (theme === 'explicit-dark') {
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-nav="financial"]')).color === 'rgb(154, 164, 178)');
    }
    await page.locator('#nav-root nav').waitFor();
    await page.locator('#footer-root footer').waitFor();

    const samples = await page.evaluate(() => {
      const style = (element) => {
        if (!element) throw new Error('Expected marketing shell element is missing');
        const computed = getComputedStyle(element);
        return { color: computed.color, background: computed.backgroundColor };
      };
      const nav = document.querySelector('#nav-root nav');
      const footer = document.querySelector('#footer-root footer');
      const demo = document.querySelector('#demo-window');
      return {
        body: style(document.body),
        nav: style(nav),
        navBrand: style(nav?.querySelector('a')),
        navFinancial: style(nav?.querySelector('[data-nav="financial"]')),
        footer: style(footer),
        footerBrand: style(footer?.querySelector('p')),
        footerDescription: style([...footer.querySelectorAll('p')].find((p) => p.textContent.includes('Local-first'))),
        footerCopyright: style([...footer.querySelectorAll('p')].find((p) => p.textContent.includes('©'))),
        demo: style(demo),
        demoTitle: style(demo?.querySelector('[data-state="empty"] p')),
        demoBody: style(demo?.querySelector('[data-state="empty"] p:nth-child(2)')),
      };
    });

    const navBackground = `rgb(${over(samples.nav.background, samples.body.background).join(',')})`;
    const checks = [
      ['nav brand', samples.navBrand.color, navBackground],
      ['nav financial link', samples.navFinancial.color, navBackground],
      ['footer brand', samples.footerBrand.color, samples.footer.background],
      ['footer description', samples.footerDescription.color, samples.footer.background],
      ['footer copyright', samples.footerCopyright.color, samples.footer.background],
      ['demo title', samples.demoTitle.color, samples.demo.background],
      ['demo body', samples.demoBody.color, samples.demo.background],
    ];
    for (const [label, foreground, background] of checks) {
      const ratio = contrast(foreground, background);
      assert.ok(ratio >= 4.5, `${theme} ${label} contrast ${ratio.toFixed(2)} is below 4.5`);
    }

    await page.setInputFiles('#pdf-input', { name: 'statement.pdf', mimeType: 'application/pdf', buffer: pdfBuffer });
    await page.locator('.demo-chip').waitFor();
    const chip = page.locator('.demo-chip').first();
    const chipSamples = await chip.evaluate((element) => {
      const name = element.querySelector('.text-xs');
      const computed = getComputedStyle(name);
      const background = getComputedStyle(element).backgroundColor;
      return { color: computed.color, background };
    });
    const chipBackground = `rgb(${over(chipSamples.background, samples.demo.background).join(',')})`;
    assert.ok(contrast(chipSamples.color, chipBackground) >= 4.5, `${theme} populated demo filename is below 4.5 contrast`);

    await page.locator('[data-job="rotate"]').click();
    await page.locator('#result-badge').filter({ hasText: 'Done' }).waitFor();
    const badgeSamples = await page.locator('#result-badge').evaluate((element) => {
      const computed = getComputedStyle(element);
      return { color: computed.color, background: computed.backgroundColor };
    });
    const badgeBackground = `rgb(${over(badgeSamples.background, samples.demo.background).join(',')})`;
    const badgeRatio = contrast(badgeSamples.color, badgeBackground);
    assert.ok(badgeRatio >= 4.5, `${theme} demo result badge contrast ${badgeRatio.toFixed(2)} is below 4.5`);
    await page.close();
  }

  const page = await browser.newPage();
  await page.goto(sitePage('financial.html'));
  assert.equal(
    await page.getByRole('link', { name: 'Start with the engine' }).getAttribute('href'),
    'features/bank-statement-to-xlsx.html',
    'financial CTA must open the statement tool page — /app is retired and the site is the product',
  );
  await page.close();
  console.log('site visibility: light, OS-dark, explicit-dark, and financial CTA passed');
} finally {
  await browser.close();
  await new Promise((closed) => server.close(closed));
}
