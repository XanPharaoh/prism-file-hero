/* Prism File Hero: shared Tailwind Play CDN theme. Loaded after the CDN script.
   Every colour here is a token from site/assets/site.css — this file may not invent a value of its own. */
tailwind.config = {
  theme: {
    extend: {
      colors: {
        ground:  'var(--bg)',
        surface: 'var(--surface)',
        sunken:  'var(--bg)',
        ink:     'var(--ink)',
        muted:   'var(--muted)',
        accent:  'var(--accent)',
        credit:  'var(--credit)',
        line:    'var(--line)',
      },
      fontFamily: {
        display: ['Outfit','Geist','system-ui','sans-serif'],
        body:    ['Geist','Outfit','system-ui','sans-serif'],
        mono:    ['"Geist Mono"','ui-monospace','SFMono-Regular','monospace'],
      },
    }
  }
};
