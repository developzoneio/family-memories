import { expect, type Page, test } from '@playwright/test';

import { ADMIN, fakePost, MEMBER } from '../src/test/fake-api';
import {
  expectNoHorizontalOverflow,
  expectOnFirstScreen,
  serveRenditions,
  setTextSize,
  simulateApi,
} from './simulated-api';

const ALBUM = 'Album Sắp ra mắt';

function getTabBar(page: Page) {
  return page.getByRole('navigation', { name: 'Thanh điều hướng' });
}

function getPlus(page: Page) {
  return getTabBar(page).getByRole('link', { name: 'Đăng bài mới' });
}

function getAddPhotos(page: Page) {
  return page.getByRole('button', { name: 'Thêm ảnh', exact: true });
}

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'desktop-1280', 'No tab bar on desktop');
  const api = await simulateApi(page);
  await serveRenditions(page);
  api.session = MEMBER;
  api.posts = Array.from({ length: 4 }, (_, index) =>
    fakePost({ id: `trip-${index}`, author: `Người Thử ${index}` }),
  );
});

test('leads from another page to the composer, and back', async ({ page }) => {
  await page.goto('/timeline');
  await getPlus(page).click();

  await expect(page).toHaveURL('/');
  await expect(getAddPhotos(page)).toBeFocused();
  await expectOnFirstScreen(page, getAddPhotos(page));

  await page.goBack();
  await expect(page).toHaveURL('/timeline');
});

test('returns to the composer from further down Home, and keeps an unfinished post', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('article').first()).toBeVisible();
  const caption = page.getByLabel('Chú thích');
  await caption.fill('Một ngày ở biển');
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect(getAddPhotos(page)).not.toBeInViewport();

  await getPlus(page).click();

  await expect(getAddPhotos(page)).toBeFocused();
  await expectOnFirstScreen(page, getAddPhotos(page));
  await expect(caption).toHaveValue('Một ngày ở biển');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('takes the focus once: not when a photo opens or closes, nor after a reload', async ({
  page,
}) => {
  await page.goto('/timeline');
  await getPlus(page).click();
  await expect(getAddPhotos(page)).toBeFocused();

  const photo = page.getByRole('button', { name: 'Mở Ảnh 1' }).first();
  await photo.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(photo).toBeFocused();

  await page.reload();
  await expect(page.getByRole('article').first()).toBeVisible();
  await expect(getAddPhotos(page)).not.toBeFocused();
});

test('goes to the title of the composer while a post is being sent', async ({
  page,
}) => {
  const api = await simulateApi(page);
  api.session = MEMBER;
  const release = api.hold('POST /api/photos');
  try {
    await page.goto('/');
    await page.getByLabel('Chọn tệp ảnh để đăng').setInputFiles({
      name: 'sample.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from([0xff, 0xd8, 0xff]),
    });
    await page
      .getByRole('main')
      .getByRole('button', { name: 'Đăng', exact: true })
      .click();
    await expect(getAddPhotos(page)).toHaveCount(0);

    await getPlus(page).click();

    await expect(
      page.getByRole('heading', { level: 2, name: 'Đăng bài mới' }),
    ).toBeFocused();
    await expect(page.getByRole('progressbar')).toBeVisible();
  } finally {
    release();
  }
});

for (const { width, percent } of [
  { width: 320, percent: 100 },
  { width: 320, percent: 200 },
  { width: 360, percent: 100 },
  { width: 360, percent: 150 },
  { width: 414, percent: 200 },
]) {
  test(`fits between four tabs at ${width} px and ${percent} % text`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-360', 'Mobile class only');
    await page.setViewportSize({ width, height: 640 });
    await setTextSize(page, percent);

    for (const { session, last } of [
      { session: MEMBER, last: 'Ảnh của tôi' },
      { session: ADMIN, last: 'Thành viên' },
    ]) {
      const api = await simulateApi(page);
      api.session = session;
      await page.goto('/my-photos');
      await expect(getPlus(page)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const names = await getTabBar(page)
        .getByRole('listitem')
        .evaluateAll((tabs) =>
          tabs.map(
            (tab) =>
              tab.querySelector('[aria-label]')?.getAttribute('aria-label') ??
              tab.textContent,
          ),
        );
      expect(names).toEqual([
        'Trang chủ',
        ALBUM,
        'Đăng bài mới',
        'Dòng thời gian',
        last,
      ]);

      // The square is large enough by itself, and nothing next to it touches it
      const square = (await getPlus(page).locator('span').boundingBox())!;
      expect(square.width).toBeGreaterThanOrEqual(44);
      expect(square.height).toBeGreaterThanOrEqual(44);
      const badge = (await getTabBar(page)
        .getByText('Sắp ra mắt')
        .boundingBox())!;
      expect(badge.x + badge.width).toBeLessThanOrEqual(square.x);
      if (percent === 100) {
        // With the border above it
        const bar = (await getTabBar(page).boundingBox())!;
        expect(Math.round(bar.height)).toBeLessThanOrEqual(77);
      }
      await expectNoHorizontalOverflow(page);

      await getPlus(page).click();
      await expect(getAddPhotos(page)).toBeFocused();
      await expectOnFirstScreen(page, getAddPhotos(page));
    }
  });
}
