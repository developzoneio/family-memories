import { expect, test } from '@playwright/test';

// The dev server of these tests proxies `/api` to a closed port (playwright.config.ts), so no API is running.
test('keeps the shell usable and explains that the server is unreachable', async ({
  page,
}) => {
  const apiResponse = page.waitForResponse('**/api/health/ready');
  await page.goto('/');

  expect((await apiResponse).ok()).toBe(false);
  await expect(page.getByRole('status')).toHaveText(
    'Chưa kết nối được máy chủ. Vui lòng thử lại sau.',
  );
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(
    page.getByRole('navigation').locator('visible=true').first(),
  ).toBeVisible();
  await expect(page.locator('body')).not.toContainText(
    /127\.0\.0\.1|localhost|ECONNREFUSED|500|502|503/,
  );
});
