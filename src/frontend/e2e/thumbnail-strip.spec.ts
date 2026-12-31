import { expect, type Locator, type Page, test } from '@playwright/test';

import { MEMBER } from '../src/test/fake-api';
import { serveRenditions, setTextSize, simulateApi } from './simulated-api';

/** Opens a photo of "Ảnh của tôi" in the viewer. */
async function openViewer(page: Page, count: number, position: number) {
  const api = await simulateApi(page);
  await serveRenditions(page);
  api.session = MEMBER;
  api.photos = Array.from({ length: count }, (_, index) => ({
    id: `photo-${index + 1}`,
    state: 'Ready',
    width: 4000,
    height: 3000,
  }));
  await page.goto('/my-photos');
  const tile = page.getByRole('button', {
    name: `Mở Ảnh ${position}`,
    exact: true,
  });
  await tile.click();
  const viewer = page.getByRole('dialog', { name: 'Trình xem ảnh' });
  await expect(viewer.getByText(`${position} / ${count}`)).toBeVisible();
  return {
    tile,
    viewer,
    strip: viewer.getByRole('navigation', { name: 'Chọn ảnh' }),
  };
}

function getThumbnail(strip: Locator, position: number, count: number) {
  return strip.getByRole('button', {
    name: `Xem ảnh ${position} trên ${count}`,
    exact: true,
  });
}

/** How far the middle of an element is from the middle of the screen, in px. */
async function measureOffset(page: Page, element: Locator) {
  const box = (await element.boundingBox())!;
  return Math.abs(box.x + box.width / 2 - page.viewportSize()!.width / 2);
}

test('shows the photo chosen in the strip, and marks the shown one', async ({
  page,
}) => {
  const { viewer, strip } = await openViewer(page, 4, 2);
  const second = getThumbnail(strip, 2, 4);
  const fourth = getThumbnail(strip, 4, 4);
  await expect(second).toHaveAttribute('aria-current', 'true');
  const box = (await second.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);

  await fourth.click();

  await expect(viewer.getByText('4 / 4')).toBeVisible();
  await expect(fourth).toHaveAttribute('aria-current', 'true');
  await expect(second).not.toHaveAttribute('aria-current');

  // The photo ends above the strip
  const photo = viewer.getByRole('img', { name: 'Ảnh 4', exact: true });
  await expect(photo).toBeInViewport();
  const { y, height } = (await photo.boundingBox())!;
  expect(y + height).toBeLessThanOrEqual((await strip.boundingBox())!.y + 1);
});

test('is one stop for the Tab key, where the arrow keys move', async ({
  page,
}) => {
  const { tile, viewer, strip } = await openViewer(page, 4, 2);
  const stops = strip.locator('button[tabindex="0"]');
  await expect(stops).toHaveCount(1);
  await stops.focus();

  await page.keyboard.press('ArrowRight');
  await expect(viewer.getByText('3 / 4')).toBeVisible();
  await expect(getThumbnail(strip, 3, 4)).toBeFocused();
  await expect(stops).toHaveCount(1);

  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(tile).toBeFocused();
});

test('follows a swipe over the photo', async ({ page }) => {
  const { viewer, strip } = await openViewer(page, 30, 15);
  const { width, height } = page.viewportSize()!;

  await page.mouse.move(width * 0.7, height / 2);
  await page.mouse.down();
  await page.mouse.move(width * 0.2, height / 2, { steps: 8 });
  await page.mouse.up();

  await expect(viewer.getByText('16 / 30')).toBeVisible();
  const shown = getThumbnail(strip, 16, 30);
  await expect(shown).toHaveAttribute('aria-current', 'true');
  await expect.poll(() => measureOffset(page, shown)).toBeLessThanOrEqual(1);
});

test('has only the pictures near its visible part, in the small rendition', async ({
  page,
}) => {
  const large = new Set<string>();
  page.on('request', (request) => {
    if (request.url().endsWith('/large')) large.add(request.url());
  });
  const { viewer, strip } = await openViewer(page, 200, 100);
  const shown = getThumbnail(strip, 100, 200);
  await expect.poll(() => measureOffset(page, shown)).toBeLessThanOrEqual(1);

  // As many as fit, the one that is cut off and two more on both sides
  const most = Math.ceil(page.viewportSize()!.width / 64) + 6;
  const pictures = strip.locator('img');
  expect(await pictures.count()).toBeLessThanOrEqual(most);
  for (const source of await pictures.evaluateAll((all) =>
    all.map((each) => each.getAttribute('src')),
  )) {
    expect(source).toMatch(/\/small$/);
  }
  expect(large.size).toBeLessThanOrEqual(3);

  // Looking further along the strip changes nothing but the strip
  await strip
    .locator('ul')
    .evaluate((list) => list.parentElement!.scrollTo({ left: 0 }));
  const first = getThumbnail(strip, 1, 200);
  await expect(first).toBeInViewport({ ratio: 1 });
  await expect(viewer.getByText('100 / 200')).toBeVisible();
  // One more: the shown photo stays in the page
  expect(await pictures.count()).toBeLessThanOrEqual(most + 1);

  await first.click();
  await expect(viewer.getByText('1 / 200')).toBeVisible();
  expect(large.size).toBeLessThanOrEqual(5);
});

test('is not there for a single photo', async ({ page }) => {
  const { strip } = await openViewer(page, 1, 1);

  await expect(strip).toHaveCount(0);
});

test('leaves its room to the photo on a phone on its side, and comes back', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-360', 'Sets its own sizes');
  const { viewer, strip } = await openViewer(page, 30, 15);
  await expect(strip).toBeVisible();

  await page.setViewportSize({ width: 740, height: 360 });
  await expect(strip).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(viewer.getByText('16 / 30')).toBeVisible();

  await page.setViewportSize({ width: 360, height: 740 });
  const shown = getThumbnail(strip, 16, 30);
  await expect(shown).toBeVisible();
  await expect.poll(() => measureOffset(page, shown)).toBeLessThanOrEqual(1);
});

test('keeps its size at 200 % text on a small phone', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-360', 'Mobile class only');
  await page.setViewportSize({ width: 320, height: 640 });
  await setTextSize(page, 200);
  const { strip } = await openViewer(page, 6, 3);

  await expect(getThumbnail(strip, 3, 6)).toBeInViewport({ ratio: 1 });
  expect((await strip.boundingBox())!.height).toBeLessThanOrEqual(80);
});
