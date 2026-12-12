// Smoke test for the LIVE production site. Catches the failures a build can't:
// a preview published to production by mistake, search engines blocked,
// drafts leaking, key pages or the CMS down.
// Run: npm run check:live   (SITE_URL overrides the URL from Site settings)
import { readdirSync, readFileSync } from 'node:fs';

const settings = JSON.parse(readFileSync(new URL('../src/content/singletons/settings.json', import.meta.url), 'utf8'));
const site = (process.env.SITE_URL || settings.siteUrl).replace(/\/$/, '');
const failures = [];
const check = (ok, message) => {
  console.log(`${ok ? '✓' : '✗'} ${message}`);
  if (!ok) failures.push(message);
};

async function get(path, { redirect = 'follow' } = {}) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(site + path, { redirect, signal: AbortSignal.timeout(20_000) });
      return { status: res.status, body: redirect === 'manual' ? '' : await res.text(), headers: res.headers };
    } catch (error) {
      if (attempt === 3) return { status: 0, body: '', headers: new Headers(), error };
      await new Promise((r) => setTimeout(r, attempt * 2000));
    }
  }
}

console.log(`Checking ${site}\n`);

const home = await get('/');
check(home.status === 200, `home page loads (HTTP ${home.status})`);
check(!/name="robots" content="noindex/i.test(home.body), 'home page is indexable (no noindex meta tag)');
check(!home.body.includes('data-preview-strip'), 'live site is a production build, not a published preview');

const robots = await get('/robots.txt');
check(robots.status === 200 && !/^Disallow:\s*\/\s*$/m.test(robots.body), 'robots.txt allows search engines');
check(/Sitemap:\s*https?:\/\//.test(robots.body), 'robots.txt links the sitemap');

const sitemap = await get('/sitemap-0.xml');
const urls = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
check(sitemap.status === 200 && urls.length > 0, `sitemap lists pages (${urls.length})`);
// Compare with the posts in the repo: every published post is live, no draft is.
const postsDir = new URL('../src/content/posts/', import.meta.url);
const repoPosts = readdirSync(postsDir)
  .filter((f) => /\.mdx?$/.test(f))
  .map((f) => ({
    slug: f.replace(/\.mdx?$/, ''),
    draft: /^status:\s*['"]?draft/m.test(readFileSync(new URL(f, postsDir), 'utf8')),
  }));
const livePosts = new Set(urls.map((u) => u.match(/\/blog\/(?!category\/|tag\/)([^/]+)\/$/)?.[1]).filter(Boolean));
const missing = repoPosts.filter((p) => !p.draft && !livePosts.has(p.slug)).map((p) => p.slug);
check(
  missing.length === 0,
  `every published post is in the sitemap${missing.length ? ` (missing: ${missing.join(', ')})` : ''}`,
);
const drafts = repoPosts.filter((p) => p.draft);
check(!drafts.some((d) => livePosts.has(d.slug)), `sitemap contains no draft posts (${drafts.length} in progress)`);
for (const d of drafts) {
  const r = await get(`/blog/${d.slug}/`);
  check(r.status === 404, `draft "${d.slug}" is not published (HTTP ${r.status})`);
}

for (const path of ['/blog/', '/search/', '/contact/', '/rss.xml', '/pagefind/pagefind-ui.js']) {
  const r = await get(path);
  check(r.status === 200, `${path} loads (HTTP ${r.status})`);
}

const cms = await get('/keystatic/');
check(cms.status === 200, `CMS admin page loads (HTTP ${cms.status})`);
const login = await get('/api/keystatic/github/login', { redirect: 'manual' });
check(
  [302, 307].includes(login.status) && (login.headers.get('location') || '').startsWith('https://github.com/'),
  `CMS GitHub login redirects to GitHub (HTTP ${login.status})`,
);

// Other addresses for the site must permanently redirect to the canonical domain.
const aliases = ['https://hbb31.netlify.app/', `https://www.${new URL(site).host}/`];
for (const alias of aliases) {
  if (new URL(alias).host === new URL(site).host) continue;
  try {
    const res = await fetch(alias, { redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    const location = res.headers.get('location') || '';
    check(
      res.status === 301 && location.replace(/\/$/, '').startsWith(site),
      `${alias} redirects to ${site} (HTTP ${res.status}${location ? ` → ${location}` : ''})`,
    );
  } catch (error) {
    check(false, `${alias} is reachable (${error.cause?.code ?? error.message})`);
  }
}

const headers = home.headers;
check(!!headers.get('content-security-policy'), 'security headers are set');

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed. See docs/PUBLISHING.md → "If the live check fails".`);
  process.exit(1);
}
console.log('\nAll live checks passed.');
