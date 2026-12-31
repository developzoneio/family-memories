import { expect, type Page, test } from '@playwright/test';

import { fakePost, MEMBER } from '../src/test/fake-api';
import {
  expectNoHorizontalOverflow,
  expectOnFirstScreen,
  serveRenditions,
  setTextSize,
  simulateApi,
} from './simulated-api';

const TITLE = 'Bài đăng của cả nhà';
const TAGLINE = 'Lưu giữ · Chia sẻ · Cùng xem lại những kỷ niệm gia đình';
// Outside the season of the Tết banner, which takes the place of this one
const ORDINARY_DAY = '2027-03-10T03:00:00Z';
const TET = '2027-02-06T03:00:00Z';

async function openHomeAt(page: Page, moment: string) {
  await page.clock.setSystemTime(new Date(moment));
  const api = await simulateApi(page);
  await serveRenditions(page);
  api.session = MEMBER;
  api.posts = [fakePost({ id: 'trip', canEdit: true, canDelete: true })];
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: TITLE }),
  ).toBeVisible();
  await expect(page.getByRole('article')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** How far the words of the banner end before the family in its picture, or null without a picture. */
async function measureRoom(page: Page) {
  return page.locator('[data-slot=family]').evaluate((family) => {
    const { left, width } = family.getBoundingClientRect();
    if (width === 0) return null;
    const banner = family.closest('svg')!.parentElement!;
    const ends = [...banner.querySelectorAll('h1, p')].flatMap((text) => {
      const words = document.createRange();
      words.selectNodeContents(text);
      return [...words.getClientRects()].map((line) => line.right);
    });
    return left - Math.max(...ends);
  });
}

test('shows the banner, with the composer on the first screen', async ({
  page,
}) => {
  await openHomeAt(page, ORDINARY_DAY);

  await expect(page.getByText(TAGLINE)).toBeInViewport({ ratio: 1 });
  expect(await measureRoom(page)).toBeGreaterThanOrEqual(4);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expectOnFirstScreen(
    page,
    page.getByRole('main').getByRole('button', { name: 'Đăng', exact: true }),
  );
  await expectNoHorizontalOverflow(page);
});

test('gives its place to the Tết banner in season', async ({ page }) => {
  await openHomeAt(page, TET);

  await expect(page.getByText('Đón Tết Đinh Mùi')).toBeVisible();
  await expect(page.getByText(TAGLINE)).toHaveCount(0);
  await expect(page.locator('[data-slot=family]')).toHaveCount(0);
});

for (const percent of [100, 125, 150, 200]) {
  test(`keeps the words off the family at ${percent} % text`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-360', 'Sets its own sizes');
    await setTextSize(page, percent);
    await openHomeAt(page, ORDINARY_DAY);

    const tight: string[] = [];
    // From a small phone to a wide window; the steps meet every layout of the banner
    for (let width = 320; width <= 1400; width += 12) {
      await page.setViewportSize({ width, height: 800 });
      const room = await measureRoom(page);
      if (room !== null && room < 4) tight.push(`${width} px: ${room}`);
    }

    expect(tight).toEqual([]);
  });

  test(`fits a screen of 320 px at ${percent} % text`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-360', 'Mobile class only');
    await page.setViewportSize({ width: 320, height: 640 });
    await setTextSize(page, percent);
    await openHomeAt(page, ORDINARY_DAY);

    // Very large text leaves room for the title only
    await expect(page.getByText(TAGLINE)).toBeVisible({
      visible: percent === 100,
    });
    await expectNoHorizontalOverflow(page);
    const composer = page.getByRole('main').getByRole('heading', { level: 2 });
    await expectOnFirstScreen(page, composer.first());
  });
}
