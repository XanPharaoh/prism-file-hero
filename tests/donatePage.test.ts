/**
 * Plan D Task D5 — the donation page can say one of five things, and each of them has to be true.
 *
 * The failure this file exists to prevent is a sentence that overstates what happened: a 202 that reads as
 * "thank you", a refresh that reads as a fresh confirmation, a network error that reads as "no donation was
 * captured" when the money may in fact have moved. So every state is asserted as text, and the counts of
 * provider calls are asserted too — a missing or malformed token must produce zero fetches, and a double click
 * must produce exactly one.
 *
 * Nothing here talks to PayPal. `fetch` is stubbed, and the only URLs the page may ever name are this
 * project's own donation routes.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HTML = readFileSync(join(ROOT, 'site', 'donate.html'), 'utf8');
const SCRIPT = readFileSync(join(ROOT, 'site', 'assets', 'donate.js'), 'utf8');
const DATA = readFileSync(join(ROOT, 'site', 'assets', 'features.data.js'), 'utf8');

const WORKER = 'https://worker.test';

const TEXT = {
  success: 'Thank you — PayPal confirmed your donation.',
  pending: 'PayPal is still processing this donation. Keep your PayPal receipt for confirmation.',
  cancelled: 'Donation cancelled. No donation was captured.',
  unconfirmed: 'PayPal did not confirm this donation. No donation was captured.',
  unknown: 'We couldn’t confirm this donation right now. Check your PayPal activity before trying again.',
  failedStart: 'Couldn’t start PayPal. Please try again.',
  didntOpen: 'PayPal didn’t open. If you’re in an in-app browser, open this page in your phone’s browser.',
};

function boot(query = '', handler: (url: string, init: any) => Response | Promise<Response> = () => Response.json({})) {
  const urls: string[] = [];
  const bodies: unknown[] = [];
  // jsdom's Location is non-configurable, so `assign` cannot be spied. jsdom reports an attempted navigation
  // on the virtual console instead, which is enough to count it — and the page's own state says whether it
  // decided to leave or refused.
  let navigations = 0;
  const vc = new VirtualConsole();
  vc.on('jsdomError', (error: any) => {
    if (/navigation/i.test(String(error?.message || error))) navigations += 1;
  });
  const dom = new JSDOM(HTML, {
    url: `https://prismfilehero.com/donate.html${query}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole: vc,
  });
  const w = dom.window as any;
  w.matchMedia = (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
  w.fetch = vi.fn(async (input: any, init: any = {}) => {
    const url = String(typeof input === 'string' ? input : input.url);
    urls.push(url);
    if (typeof init.body === 'string') {
      try {
        bodies.push(JSON.parse(init.body));
      } catch {
        bodies.push(init.body);
      }
    }
    return handler(url, init);
  });
  Object.defineProperty(w.document, 'readyState', { value: 'complete', configurable: true });
  w.eval(DATA);
  // the page reads the Worker origin from the shared data module; tests point it at a local stand-in
  w.PRISM.WORKER = WORKER;
  w.eval(SCRIPT);
  const status = () => (w.document.querySelector('#donate-status') || {}).textContent || '';
  const button = () => w.document.querySelector('#donate-submit') as HTMLButtonElement;
  return {
    w,
    urls,
    bodies,
    status,
    button,
    navigations: () => navigations,
    text: () => w.document.body.textContent.replace(/\s+/g, ' '),
  };
}

afterEach(() => {
  // Real timers back first: a test that fails while fake timers are installed must not leave the rest
  // of the file waiting on a clock nothing advances.
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the donation form', () => {
  it('defaults to the middle preset and renames the button as the choice changes', () => {
    const p = boot();
    expect(p.button().textContent?.trim()).toBe('Donate $5 with PayPal');
    const ten = p.w.document.querySelector('input[value="10.00"]') as HTMLInputElement;
    expect(ten, '$10 is not offered').toBeTruthy();
    expect(ten.checked, 'only the default may start checked').toBe(false);
    ten.checked = true;
    ten.dispatchEvent(new p.w.Event('change', { bubbles: true }));
    expect(p.button().textContent?.trim()).toBe('Donate $10 with PayPal');
    const three = p.w.document.querySelector('input[value="3.00"]') as HTMLInputElement;
    three.checked = true;
    three.dispatchEvent(new p.w.Event('change', { bubbles: true }));
    expect(p.button().textContent?.trim()).toBe('Donate $3 with PayPal');
    p.w.close();
  });

  it('presents a radio group with a legend and the checked default', () => {
    const p = boot();
    const group = p.w.document.querySelector('#donate-amounts');
    expect(group?.tagName).toBe('FIELDSET');
    expect(group?.querySelector('legend')?.textContent?.trim()).toBe('Choose an amount');
    const labels = [...group.querySelectorAll('.donate-option')].map((l: any) => l.textContent.trim());
    expect(labels).toEqual(['$3', '$5', '$10', 'Custom']);
    expect((p.w.document.querySelector('input[value="5.00"]') as HTMLInputElement).checked).toBe(true);
    expect(p.w.document.querySelector('input[value="10.00"]')).toBeTruthy();
    p.w.close();
  });

  it('offers a quiet way to the contact page when something is not working as intended', () => {
    const p = boot();
    const cta = p.w.document.querySelector('a.home-cta-quiet[href="/support"]') as HTMLAnchorElement;
    expect(cta, 'the donate page lost its contact CTA').toBeTruthy();
    expect(cta.textContent?.trim()).toBe('Something not working as intended? Contact us');
    p.w.close();
  });

  it('shows the custom amount field only while Custom is the chosen option', () => {
    const p = boot();
    const wrap = p.w.document.querySelector('.donate-custom') as HTMLElement;
    expect(wrap.hidden, 'the field must be hidden under the default preset').toBe(true);
    const radio = p.w.document.querySelector('#donate-custom-radio') as HTMLInputElement;
    radio.checked = true;
    radio.dispatchEvent(new p.w.Event('change', { bubbles: true }));
    expect(wrap.hidden, 'choosing Custom reveals the field').toBe(false);
    const five = p.w.document.querySelector('input[value="5.00"]') as HTMLInputElement;
    five.checked = true;
    five.dispatchEvent(new p.w.Event('change', { bubbles: true }));
    expect(wrap.hidden, 'going back to a preset hides it again').toBe(true);
    p.w.close();
  });

  it('takes a custom amount: typing selects Custom, relabels the button, and sends it to the cent', async () => {
    const p = boot('', () => Response.json({ orderId: '5O190127TN364715T', approvalUrl: 'https://www.paypal.com/checkoutnow?token=5O190127TN364715T' }));
    const input = p.w.document.querySelector('#donate-custom-amount') as HTMLInputElement;
    const radio = p.w.document.querySelector('#donate-custom-radio') as HTMLInputElement;
    input.value = '7.50';
    input.dispatchEvent(new p.w.Event('input', { bubbles: true }));
    expect(radio.checked, 'typing an amount selects Custom').toBe(true);
    expect(p.button().textContent?.trim()).toBe('Donate $7.50 with PayPal');
    p.button().click();
    await new Promise((r) => setTimeout(r, 30));
    expect(p.bodies[0]).toEqual({ amount: '7.50' });
    p.w.close();
  });

  it('rounds a whole custom amount to two decimals and refuses anything outside $1-$500', async () => {
    const p = boot('', () => Response.json({ orderId: '5O190127TN364715T', approvalUrl: 'https://www.paypal.com/checkoutnow?token=5O190127TN364715T' }));
    const input = p.w.document.querySelector('#donate-custom-amount') as HTMLInputElement;
    const radio = p.w.document.querySelector('#donate-custom-radio') as HTMLInputElement;
    radio.checked = true;
    radio.dispatchEvent(new p.w.Event('change', { bubbles: true }));
    for (const bad of ['', '0.50', '501', 'abc']) {
      input.value = bad;
      input.dispatchEvent(new p.w.Event('input', { bubbles: true }));
      p.button().click();
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(p.urls, 'an invalid custom amount must not start a request').toEqual([]);
    expect(p.status()).toBe('Enter an amount between $1 and $500.');
    input.value = '12';
    input.dispatchEvent(new p.w.Event('input', { bubbles: true }));
    expect(p.button().textContent?.trim()).toBe('Donate $12 with PayPal');
    p.button().click();
    await new Promise((r) => setTimeout(r, 30));
    expect(p.bodies[0]).toEqual({ amount: '12.00' });
    p.w.close();
  });

  it('sends exactly one create for a double click, and disables the button', async () => {
    const p = boot('', () => Response.json({ orderId: '5O190127TN364715T', approvalUrl: 'https://www.paypal.com/checkoutnow?token=5O190127TN364715T' }));
    const ten = p.w.document.querySelector('input[value="10.00"]') as HTMLInputElement;
    ten.checked = true;
    ten.dispatchEvent(new p.w.Event('change', { bubbles: true }));
    p.button().click();
    p.button().click();
    await new Promise((r) => setTimeout(r, 30));
    expect(p.urls.length, 'two submits must produce one create').toBe(1);
    expect(p.bodies[0]).toEqual({ amount: '10.00' });
    expect(p.navigations(), 'two submits must leave PayPal once, not twice').toBe(1);
    p.w.close();
  });

  it('only ever calls this project’s donation routes', async () => {
    const p = boot('', () => Response.json({ orderId: '5O190127TN364715T', approvalUrl: 'https://www.paypal.com/checkoutnow?token=5O190127TN364715T' }));
    p.button().click();
    await new Promise((r) => setTimeout(r, 30));
    p.w.document.querySelector('#donate-submit').click();
    await new Promise((r) => setTimeout(r, 30));
    for (const url of p.urls) {
      expect(url, `the page called ${url}`).toMatch(/\/api\/donations\/paypal\//);
      expect(url).not.toMatch(/entitlement|billing|usage|execute/i);
    }
    p.w.close();
  });

  it('follows an https approval link and refuses any other scheme', async () => {
    const good = boot('', () => Response.json({ orderId: '5O190127TN364715T', approvalUrl: 'https://www.paypal.com/checkoutnow?token=5O190127TN364715T' }));
    good.button().click();
    await new Promise((r) => setTimeout(r, 30));
    expect(good.navigations()).toBe(1);
    expect(good.status(), 'a good link must not read as a failure').toBe('');
    expect(good.button().disabled, 'the page is leaving; the button stays dead').toBe(true);
    good.w.close();

    for (const approvalUrl of ['http://www.paypal.com/checkoutnow', 'javascript:alert(1)', 'https://paypal.com.evil.example/checkoutnow', 'data:text/html,x', 'not a url']) {
      const bad = boot('', () => Response.json({ orderId: '5O190127TN364715T', approvalUrl }));
      bad.button().click();
      await new Promise((r) => setTimeout(r, 30));
      expect(bad.navigations(), `${approvalUrl} must not be followed`).toBe(0);
      expect(bad.status()).toContain('Couldn’t start PayPal');
      expect(bad.button().disabled, `${approvalUrl} left the button dead`).toBe(false);
      bad.w.close();
    }
  });

  it('says so, and re-enables the button, when the create fails', async () => {
    for (const responder of [
      () => new Response('{}', { status: 502 }),
      () => new Response('{}', { status: 429 }),
      () => {
        throw new Error('network down');
      },
    ]) {
      const p = boot('', responder);
      p.button().click();
      await new Promise((r) => setTimeout(r, 30));
      expect(p.status()).toContain(TEXT.failedStart);
      expect(p.button().disabled).toBe(false);
      expect(p.navigations()).toBe(0);
      p.w.close();
    }
  });

  it('re-enables the button and points at the phone browser when the navigation never happens', async () => {
    // Some in-app browsers refuse the navigation and leave the payer on this page with a dead button and
    // no explanation. The page must notice it is still here and offer the way out. Fake timers stand in
    // for the 8-second wait; the page's own window timers are wired to them because jsdom's are separate.
    vi.useFakeTimers();
    const p = boot('', () => Response.json({ orderId: '5O190127TN364715T', approvalUrl: 'https://www.paypal.com/checkoutnow?token=5O190127TN364715T' }));
    p.w.setTimeout = setTimeout;
    p.w.clearTimeout = clearTimeout;
    p.button().click();
    await vi.advanceTimersByTimeAsync(30);
    expect(p.navigations(), 'the approval link was followed').toBe(1);
    expect(p.button().disabled, 'while the page believes it is leaving').toBe(true);
    expect(p.status(), 'no failure may be claimed while the navigation is still in flight').toBe('');
    await vi.advanceTimersByTimeAsync(8000);
    expect(p.status(), 'still here after 8s: say why and offer the way out').toBe(TEXT.didntOpen);
    expect(p.button().disabled, 'the visitor must be able to retry').toBe(false);
    expect(p.urls.length, 'the retry advice must not create another order on its own').toBe(1);
    vi.useRealTimers();
    p.w.close();
  });

  it('never claims PayPal did not open once the page has been hidden', async () => {
    // The 8-second sentence is only true while the page is still the one that tried to leave. A page that
    // has been hidden — the navigation really happened, or the tab is being frozen into the back/forward
    // cache — must not wake up asserting PayPal never opened.
    vi.useFakeTimers();
    const p = boot('', () => Response.json({ orderId: '5O190127TN364715T', approvalUrl: 'https://www.paypal.com/checkoutnow?token=5O190127TN364715T' }));
    p.w.setTimeout = setTimeout;
    p.w.clearTimeout = clearTimeout;
    p.button().click();
    await vi.advanceTimersByTimeAsync(30);
    expect(p.navigations(), 'the approval link was followed').toBe(1);
    p.w.dispatchEvent(new p.w.Event('pagehide'));
    await vi.advanceTimersByTimeAsync(8000);
    expect(p.status(), 'a hidden page must not claim PayPal never opened').toBe('');
    expect(p.button().disabled, 'and must not quietly revive the button mid-leave').toBe(true);
    p.w.close();
  });

  it('starts over as the idle form when it comes back from the back/forward cache', async () => {
    vi.useFakeTimers();
    const p = boot('', () => Response.json({ orderId: '5O190127TN364715T', approvalUrl: 'https://www.paypal.com/checkoutnow?token=5O190127TN364715T' }));
    p.w.setTimeout = setTimeout;
    p.w.clearTimeout = clearTimeout;
    p.button().click();
    await vi.advanceTimersByTimeAsync(30);
    expect(p.button().disabled, 'the page believes it is leaving').toBe(true);
    p.w.dispatchEvent(new p.w.Event('pagehide'));
    const restored = new p.w.Event('pageshow');
    (restored as any).persisted = true;
    p.w.dispatchEvent(restored);
    expect(p.status(), 'a restored page must not keep a sentence about the order it left with').toBe('');
    expect(p.button().disabled, 'the visitor must be able to donate again').toBe(false);
    p.button().click();
    await vi.advanceTimersByTimeAsync(30);
    expect(p.urls.length, 'the restored page must be able to create a new order').toBe(2);
    p.w.close();
  });

  it('leaves an ordinary pageshow alone', async () => {
    vi.useFakeTimers();
    const p = boot('', () => Response.json({ orderId: '5O190127TN364715T', approvalUrl: 'https://www.paypal.com/checkoutnow?token=5O190127TN364715T' }));
    p.w.setTimeout = setTimeout;
    p.w.clearTimeout = clearTimeout;
    p.button().click();
    await vi.advanceTimersByTimeAsync(30);
    const fresh = new p.w.Event('pageshow');
    (fresh as any).persisted = false;
    p.w.dispatchEvent(fresh);
    expect(p.button().disabled, 'a first load is not a restore, and the page is still leaving').toBe(true);
    p.w.close();
  });
});

describe('the return states', () => {
  const returned = (token: string) => `?donation=returned&token=${token}`;

  it('confirms only a captured order, and strips the token from the URL', async () => {
    const p = boot(returned('5O190127TN364715T'), (url) =>
      url.includes('/capture') ? Response.json({ status: 'COMPLETED' }) : Response.json({}),
    );
    await new Promise((r) => setTimeout(r, 40));
    expect(p.status()).toBe(TEXT.success);
    expect(p.w.location.search, 'the token is still in the URL').toBe('');
    expect(p.w.location.href).not.toContain('token=');
    expect(p.urls.filter((u) => u.includes('/capture')).length).toBe(1);
    p.w.close();
  });

  it('never calls capture twice for one return', async () => {
    const p = boot(returned('5O190127TN364715T'), () => Response.json({ status: 'COMPLETED' }));
    await new Promise((r) => setTimeout(r, 40));
    p.button().click();
    await new Promise((r) => setTimeout(r, 40));
    expect(p.urls.filter((u) => u.includes('/capture')).length).toBe(1);
    p.w.close();
  });

  it('shows the pending sentence for a 202, not a thank-you', async () => {
    const p = boot(returned('5O190127TN364715T'), () => new Response(JSON.stringify({ status: 'PENDING' }), { status: 202 }));
    await new Promise((r) => setTimeout(r, 40));
    expect(p.status()).toBe(TEXT.pending);
    expect(p.status()).not.toContain('Thank you');
    p.w.close();
  });

  it('calls a 409 unconfirmed', async () => {
    const p = boot(returned('5O190127TN364715T'), () => new Response('{}', { status: 409 }));
    await new Promise((r) => setTimeout(r, 40));
    expect(p.status()).toBe(TEXT.unconfirmed);
    p.w.close();
  });

  it('refuses to guess when the token is missing or malformed, without calling anything', async () => {
    for (const query of ['?donation=returned', '?donation=returned&token=abc', '?donation=returned&token=%27%27', '?donation=returned&token=' + 'A'.repeat(40)]) {
      const p = boot(query, () => Response.json({ status: 'COMPLETED' }));
      await new Promise((r) => setTimeout(r, 30));
      expect(p.status(), `${query} should read as unconfirmed`).toBe(TEXT.unconfirmed);
      expect(p.urls, `${query} must not call the provider`).toEqual([]);
      p.w.close();
    }
  });

  it('reports the unknown state for a network error, 429 or 5xx — and never claims nothing was captured', async () => {
    const cases = [
      () => {
        throw new Error('network down');
      },
      () => new Response('{}', { status: 429 }),
      () => new Response('{}', { status: 500 }),
      () => new Response('{}', { status: 502 }),
    ];
    for (const responder of cases) {
      const p = boot(returned('5O190127TN364715T'), responder);
      await new Promise((r) => setTimeout(r, 40));
      expect(p.status()).toBe(TEXT.unknown);
      expect(p.status()).not.toContain('No donation was captured');
      expect(p.status()).not.toContain('Thank you');
      p.w.close();
    }
  });

  it('says cancelled, without calling anything, for a cancel return', async () => {
    const p = boot('?donation=cancelled&token=ABCDEFGHIJ12', () => Response.json({ status: 'COMPLETED' }));
    await new Promise((r) => setTimeout(r, 30));
    expect(p.status()).toBe(TEXT.cancelled);
    expect(p.urls).toEqual([]);
    expect(p.w.location.search).toBe('');
    p.w.close();
  });

  it('shows the idle form, and no status sentence, with no donation parameter', () => {
    const p = boot('', () => Response.json({}));
    expect(p.status()).toBe('');
    expect(p.w.document.querySelector('#donate-form')).toBeTruthy();
    p.w.close();
  });
});

describe('the page itself', () => {
  it('says the one line the brief asks for, and no small print', () => {
    const p = boot();
    const text = p.text();
    expect(text).toContain('Buy us a coffee');
    expect(text).toContain('Prism File Hero is free. If it saves you time, a small donation helps keep it running.');
    // The two small-print paragraphs are gone; what stays is the amounts, the button and the status line.
    expect(text).not.toMatch(/does not receive or store|community-supported|tax[- ]deductible/i);
    expect(text).toContain('Donate $5 with PayPal');
    p.w.close();
  });

  it('is not indexed and does not embed PayPal code', () => {
    expect(HTML).toMatch(/<meta name="robots" content="noindex"/);
    expect(HTML).not.toMatch(/<script[^>]+src="[^"]*paypal/i);
    expect(HTML).not.toMatch(/<iframe[^>]+paypal/i);
    expect(HTML).not.toMatch(/paypal\.com[^"']*\.(js|css)/i);
    expect(HTML).not.toMatch(/gradient\s*\(|#0b0f16|prefers-color-scheme/i);
  });

  it('keeps the status region announced and the form usable without javascript claims', () => {
    const p = boot();
    const status = p.w.document.querySelector('#donate-status');
    expect(status.getAttribute('role')).toBe('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    p.w.close();
  });
});
