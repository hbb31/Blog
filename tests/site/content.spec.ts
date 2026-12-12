import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { categoriesWithPosts, drafts, published } from './posts';

// The production URL comes from Site settings in the CMS.
const SITE = new URL(JSON.parse(readFileSync('src/content/singletons/settings.json', 'utf8')).siteUrl).origin;

const POST = '/blog/10-best-github-ai-repos/';

test('drafts are excluded from production output', async ({ page, request }) => {
  const rss = await (await request.get('/rss.xml')).text();
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  // Exactly the published posts are built and listed: no more, no less.
  const builtPosts = [...sitemap.matchAll(/\/blog\/(?!category\/|tag\/)([^/<]+)\/<\/loc>/g)].map((m) => m[1]).sort();
  expect(builtPosts).toEqual(published.map((p) => p.slug).sort());
  // Any drafts in progress never appear anywhere.
  await page.goto('/blog/');
  for (const draft of drafts) {
    expect((await request.get(`/blog/${draft.slug}/`)).status()).toBe(404);
    await expect(page.getByText(draft.title, { exact: true })).toHaveCount(0);
    expect(rss).not.toContain(draft.slug);
    expect(sitemap).not.toContain(draft.slug);
  }
});

test('every post has categories, author bio, share buttons and newsletter', async ({ page }) => {
  const sitemap = readFileSync('dist/sitemap-0.xml', 'utf8');
  const posts = [...sitemap.matchAll(/<loc>[^<]*?(\/blog\/(?!category|tag)[^/<]+\/)<\/loc>/g)].map((m) => m[1]!);
  expect(posts.length).toBe(published.length);
  for (const path of posts) {
    await page.goto(path);
    await expect(page.locator('.post__cats .badge').first()).toBeVisible();
    await expect(page.locator('.post .author--box')).toBeVisible();
    await expect(page.locator('.post .share')).toBeVisible();
    await expect(page.locator('.post .newsletter--large form')).toBeVisible();
    await expect(page.locator('aside.sidebar .newsletter form')).toBeAttached();
  }
});

test('share links are correct and load no third-party scripts', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost')) external.push(r.url());
  });
  await page.goto(POST);
  const url = encodeURIComponent(`${SITE}${POST}`);
  const share = page.locator('.share');
  await expect(share.locator('[data-share="x"]')).toHaveAttribute(
    'href',
    new RegExp(`^https://x\\.com/intent/post\\?url=${url}`),
  );
  await expect(share.locator('[data-share="linkedin"]')).toHaveAttribute(
    'href',
    `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
  );
  await expect(share.locator('[data-share="facebook"]')).toHaveAttribute(
    'href',
    `https://www.facebook.com/sharer/sharer.php?u=${url}`,
  );
  await expect(share.locator('[data-share="reddit"]')).toHaveAttribute(
    'href',
    new RegExp(`^https://www\\.reddit\\.com/submit\\?url=${url}`),
  );
  await expect(share.locator('[data-share="email"]')).toHaveAttribute('href', /^mailto:\?subject=/);
  for (const name of ['x', 'linkedin', 'facebook', 'reddit']) {
    await expect(share.locator(`[data-share="${name}"]`)).toHaveAttribute('target', '_blank');
    await expect(share.locator(`[data-share="${name}"]`)).toHaveAttribute('rel', /noopener/);
    await expect(share.locator(`[data-share="${name}"]`)).toHaveAttribute('aria-label', /Share on/);
  }
  expect(external).toEqual([]);
});

test('post page has SEO metadata and JSON-LD', async ({ page }) => {
  await page.goto(POST);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE}${POST}`);
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article');
  const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(ogImage?.startsWith(`${SITE}/_astro/`)).toBe(true);
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(ld['@type']).toBe('Article');
  expect(ld.headline).toBe('The 10 best AI repos on GitHub right now');
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  // Production builds never carry the "Preview build" strip.
  await expect(page.locator('[data-preview-strip]')).toHaveCount(0);
});

test('post page shows reading time, TOC, footnotes and related posts', async ({ page }) => {
  await page.goto(POST);
  await expect(page.locator('.post__byline')).toContainText('min read');
  await expect(page.locator('details.toc')).toBeAttached();
  await expect(page.locator('[data-footnotes]')).toBeAttached();
  await expect(page.locator('figure figcaption').first()).toBeVisible();
  await expect(page.locator('.related .post-card')).toHaveCount(Math.min(3, published.length - 1));
});

test('newsletter and contact forms render', async ({ page }) => {
  await page.goto('/');
  const nl = page.locator('aside .newsletter form');
  await expect(nl).toHaveAttribute('action', /^https:\/\/buttondown\.com\/api\/emails\/embed-subscribe\//);
  await expect(nl).toHaveAttribute('method', 'post');
  await expect(nl.getByLabel('Email address')).toHaveAttribute('type', 'email');

  await page.goto('/contact/');
  const form = page.locator('form[name="contact"]');
  await expect(form).toHaveAttribute('data-netlify', 'true');
  await expect(form).toHaveAttribute('netlify-honeypot', 'bot-field');
  await expect(form.getByLabel('Name')).toBeVisible();
  await expect(form.getByLabel('Email')).toBeVisible();
  await expect(form.getByLabel('Message')).toBeVisible();
  // Honeypot: off-screen, out of the tab order and hidden from assistive tech.
  await expect(form.locator('input[name="bot-field"]')).toHaveAttribute('tabindex', '-1');
  await expect(form.locator('.contact-form__honeypot')).toHaveAttribute('aria-hidden', 'true');
});

test('contact form shows a success message when submitted', async ({ page }) => {
  await page.goto('/contact/');
  const form = page.locator('form[name="contact"]');
  await form.getByLabel('Name').fill('Test');
  await form.getByLabel('Email').fill('test@example.com');
  await form.getByLabel('Message').fill('Hello');
  await form.getByRole('button', { name: 'Send message' }).click();
  await expect(form.getByRole('status')).toHaveText(/Thanks/);
});

test('memes use the image-first layout with meaningful alt text', async ({ page }) => {
  test.skip(!categoriesWithPosts.includes('memes'), 'No Memes posts yet');
  await page.goto('/blog/category/memes/');
  const card = page.locator('.post-list .post-card--image').first();
  await expect(card).toBeVisible();
  await expect(card.locator('img')).toHaveAttribute('alt', /.+/);
  await expect(card.locator('.post-card__excerpt')).toHaveCount(0);
  // Other categories use regular grid cards with excerpts.
  await page.goto('/blog/category/information-technology/');
  await expect(page.locator('.post-list .post-card--image')).toHaveCount(0);
  await expect(page.locator('.post-list .post-card__excerpt').first()).toBeVisible();
});

test('home page has the magazine layout', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.hero .post-card--hero')).toHaveCount(1);
  // The big banner is always the newest post (the first card on /blog/, which is newest first).
  const heroTitle = await page.locator('.hero .post-card--hero .post-card__title a').innerText();
  await page.goto('/blog/');
  await expect(page.locator('.post-list .post-card__title a').first()).toHaveText(heroTitle);
  await page.goto('/');
  await expect(page.locator('.hero .post-card--side').first()).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Trending topics' })).toBeVisible();
  // Each category with posts gets a section with a "View all" link to its archive; empty ones are skipped.
  for (const id of categoriesWithPosts) {
    await expect(page.locator(`section a.section-head__more[href="/blog/category/${id}/"]`)).toBeVisible();
  }
  await expect(page.locator('section a.section-head__more[href^="/blog/category/"]')).toHaveCount(
    categoriesWithPosts.length,
  );
});

test('wordmark shows the site title and links home', async ({ page }) => {
  await page.goto('/blog/');
  const mark = page.getByRole('link', { name: 'The Randos', exact: true });
  await expect(mark).toBeVisible();
  await mark.click();
  await expect(page).toHaveURL(/\/$/);
});

test('CMS pages get their own routes', async ({ request }) => {
  expect((await request.get('/colophon/')).status()).toBe(200);
  expect((await request.get('/about/')).status()).toBe(200);
});

test('RSS, sitemap and robots.txt exist', async ({ request }) => {
  expect((await request.get('/rss.xml')).status()).toBe(200);
  expect((await request.get('/sitemap-index.xml')).status()).toBe(200);
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap:');
});

test('dark mode toggle switches and persists the theme', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Toggle dark mode' }).click();
  const theme = await page.locator('html').getAttribute('data-theme');
  expect(theme === 'dark' || theme === 'light').toBe(true);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme!);
});
