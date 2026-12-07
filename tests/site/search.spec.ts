import { expect, test } from '@playwright/test';

test('search finds posts by words in the body text', async ({ page }) => {
  // "PagedAttention" only appears in the body text of one post.
  await page.goto('/search/?q=PagedAttention');
  await expect(page.locator('.pagefind-ui__result-link').first()).toHaveText(
    'The 10 best AI repos on GitHub right now',
  );
});

test('header search submits to the search page and prefills the query', async ({ page }) => {
  await page.goto('/blog/');
  await page.locator('#header-search-input').fill('kitchen');
  await page.locator('#header-search-input').press('Enter');
  await expect(page).toHaveURL(/\/search\/\?q=kitchen/);
  await expect(page.locator('.pagefind-ui__search-input')).toHaveValue('kitchen');
  await expect(page.locator('.pagefind-ui__result-link').first()).toHaveText('A slower kitchen');
});

test('search never returns drafts', async ({ page }) => {
  // Pagefind falls back to loose matches for unknown words, so check the draft
  // itself never appears rather than expecting zero results.
  for (const q of ['DRAFTSECRETWORD', 'Sample draft post']) {
    await page.goto(`/search/?q=${encodeURIComponent(q)}`);
    await expect(page.locator('.pagefind-ui__message')).toBeVisible();
    await expect(page.locator('.pagefind-ui__result-link', { hasText: 'Sample draft post' })).toHaveCount(0);
    await expect(page.locator('a[href*="sample-draft-post"]')).toHaveCount(0);
  }
});

test('search offers a category filter', async ({ page }) => {
  await page.goto('/search/?q=habits');
  await expect(page.locator('.pagefind-ui__filter-name', { hasText: 'category' })).toBeVisible();
});
