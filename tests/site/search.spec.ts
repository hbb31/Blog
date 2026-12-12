import { expect, test } from '@playwright/test';
import { drafts } from './posts';

test('search finds posts by words in the body text', async ({ page }) => {
  // "PagedAttention" only appears in the body text of one post.
  await page.goto('/search/?q=PagedAttention');
  await expect(page.locator('.pagefind-ui__result-link').first()).toHaveText(
    'The 10 best AI repos on GitHub right now',
  );
});

test('header search submits to the search page and prefills the query', async ({ page }) => {
  await page.goto('/blog/');
  await page.locator('#header-search-input').fill('laptops');
  await page.locator('#header-search-input').press('Enter');
  await expect(page).toHaveURL(/\/search\/\?q=laptops/);
  await expect(page.locator('.pagefind-ui__search-input')).toHaveValue('laptops');
  await expect(page.locator('.pagefind-ui__result-link').first()).toHaveText(
    'RAMageddon: making laptops last longer when new ones cost a fortune',
  );
});

test('search never returns drafts', async ({ page }) => {
  test.skip(drafts.length === 0, 'No drafts in progress');
  // Pagefind falls back to loose matches for unknown words, so check each draft
  // itself never appears rather than expecting zero results.
  for (const draft of drafts) {
    await page.goto(`/search/?q=${encodeURIComponent(draft.title)}`);
    await expect(page.locator('.pagefind-ui__message')).toBeVisible();
    await expect(page.locator(`a[href*="/blog/${draft.slug}/"]`)).toHaveCount(0);
  }
});

test('search offers a category filter', async ({ page }) => {
  await page.goto('/search/?q=GitHub');
  await expect(page.locator('.pagefind-ui__filter-name', { hasText: 'category' })).toBeVisible();
});
