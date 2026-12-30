import { expect, type Locator, type Page, test } from '@playwright/test';

import { fakePost, MEMBER } from '../src/test/fake-api';
import {
  expectNoHorizontalOverflow,
  serveRenditions,
  setTextSize,
  simulateApi,
} from './simulated-api';

const GREETING = 'Đón Tết Đinh Mùi';
const TITLE = 'Bài đăng của cả nhà';
// Mùng 1, and the last moment before the banner
const IN_SEASON = '2027-02-06T03:00:00Z';
const BEFORE_SEASON = '2027-01-29T16:59:00Z';

/** Opens Home at a moment, and gives the files of the greeting's font that the page asks for. */
async function openHomeAt(page: Page, moment: string) {
  const fonts: string[] = [];
  page.on('request', (request) => {
    if (/charm.*\.woff2/.test(request.url())) {
      fonts.push(request.url());
    }
  });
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
  return fonts;
}

/** The parts of the picture that lie under the words of the banner, or almost touch them. */
async function findPictureUnderWords(page: Page) {
  return page.getByText(GREETING).evaluate((greeting) => {
    // In pixels, at the sides: letters are a little wider on some systems
    const ROOM = 4;
    const banner = greeting.parentElement!;
    const lines = [greeting, banner.querySelector('h1')!].flatMap((text) => {
      const words = document.createRange();
      words.selectNodeContents(text);
      return [...words.getClientRects()];
    });

    return [...banner.querySelectorAll('svg :is(path, circle, ellipse, use)')]
      .filter((shape) => shape.closest('defs') === null)
      .filter((shape) => {
        const box = shape.getBoundingClientRect();

        return (
          box.width > 0 &&
          lines.some(
            (line) =>
              line.left - ROOM < box.right &&
              line.right + ROOM > box.left &&
              line.top < box.bottom &&
              line.bottom > box.top,
          )
        );
      })
      .map((shape) => shape.outerHTML.slice(0, 120));
  });
}

/** Can be seen without scrolling, and the bar at the bottom of a small screen does not cover it. */
async function expectOnFirstScreen(page: Page, part: Locator) {
  await expect(part).toBeInViewport({ ratio: 1 });
  const bar = page.getByRole('navigation', { name: 'Thanh điều hướng' });
  if ((await bar.isVisible()) === true) {
    const box = (await part.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(
      (await bar.boundingBox())!.y,
    );
  }
}

test('greets the family for Tết, with the composer on the first screen', async ({
  page,
}) => {
  const fonts = await openHomeAt(page, IN_SEASON);

  await expect(page.getByText(GREETING)).toBeInViewport({ ratio: 1 });
  expect(new Set(fonts).size).toBe(2);
  expect(await findPictureUnderWords(page)).toEqual([]);
  await expectOnFirstScreen(
    page,
    page.getByRole('main').getByRole('button', { name: 'Đăng', exact: true }),
  );
  await expectNoHorizontalOverflow(page);
});

test('leaves Home as it is outside the season', async ({ page }) => {
  const fonts = await openHomeAt(page, BEFORE_SEASON);

  await expect(page.getByText(GREETING)).toHaveCount(0);
  expect(fonts).toEqual([]);
});

for (const percent of [100, 150, 200]) {
  test(`fits a screen of 320 px at ${percent} % text`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-360', 'Mobile class only');
    await page.setViewportSize({ width: 320, height: 640 });
    await setTextSize(page, percent);
    await openHomeAt(page, IN_SEASON);

    await expect(page.getByText(GREETING)).toBeInViewport({ ratio: 1 });
    expect(await findPictureUnderWords(page)).toEqual([]);
    await expectNoHorizontalOverflow(page);
    const composer = page.getByRole('main').getByRole('heading', { level: 2 });
    await expectOnFirstScreen(page, composer.first());
  });
}
