import { expect, test } from '@playwright/test';

test.use({ javaScriptEnabled: false });

test('category and tag filters work without JavaScript', async ({ page }) => {
  await page.goto('/blog/');
  const filters = page.getByRole('navigation', { name: 'Filter posts' });
  await filters.getByRole('link', { name: /Games/ }).click();
  await expect(page).toHaveURL(/\/blog\/category\/games\/$/);
  await expect(
    page.getByRole('navigation', { name: 'Filter posts' }).getByRole('link', { name: /Games/ }),
  ).toHaveAttribute('aria-current', 'page');
  const titles = await page.locator('.post-list .post-card__title').allInnerTexts();
  expect(titles).toContain('GTA 6 reviews: what the critics are saying');
  expect(titles).not.toContain('The 10 best AI repos on GitHub right now');

  await page.getByRole('link', { name: '#self-hosting' }).click();
  await expect(page).toHaveURL(/\/blog\/tag\/self-hosting\/$/);
  await expect(page.locator('.post-list .post-card__title')).toHaveText(['The 10 best AI repos on GitHub right now']);
});

test('without JavaScript the Categories nav item is a plain link', async ({ page }) => {
  await page.goto('/');
  const link = page.locator('#site-nav').getByRole('link', { name: 'Categories' });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', '/blog/#categories');
});
