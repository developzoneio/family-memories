import { expect, test } from '@playwright/test';

import { MEMBER } from '../src/test/fake-api';
import {
  expectNoHorizontalOverflow,
  expectUsableControls,
  simulateApi,
} from './simulated-api';

// The dev server of these tests proxies `/api` to a closed port (playwright.config.ts), so no API is running.
test('explains that there is no connection, and opens the app when it is back', async ({
  page,
}) => {
  const apiResponse = page.waitForResponse('**/api/access/me');
  await page.goto('/');

  expect((await apiResponse).ok()).toBe(false);
  await expect(
    page.getByRole('heading', { name: 'Chưa kết nối được' }),
  ).toBeVisible();
  // Not mistaken for being signed out (SPEC-004 T4-301)
  await expect(page.getByText(/đường link/)).toHaveCount(0);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(
    /127\.0\.0\.1|localhost|ECONNREFUSED|500|502|503/,
  );
  await expectNoHorizontalOverflow(page);
  await expectUsableControls(page, page.getByRole('main'));

  const api = await simulateApi(page);
  api.session = MEMBER;
  await page.getByRole('button', { name: 'Thử lại' }).click();

  await expect(page.getByText('Chưa có bài đăng nào.')).toBeVisible();
});

test('keeps the app usable when the server stops later', async ({ page }) => {
  const api = await simulateApi(page);
  api.session = MEMBER;
  api.fail('GET /api/posts', 503);
  await page.goto('/');

  await expect(page.getByRole('alert')).toHaveText(
    'Chưa tải được bài đăng. Vui lòng kiểm tra mạng rồi thử lại.',
  );
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();
  await expect(
    page.getByRole('navigation').locator('visible=true').first(),
  ).toBeVisible();
});
