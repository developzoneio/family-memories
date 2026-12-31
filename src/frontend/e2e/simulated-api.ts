/// <reference types="node" />

import {
  expect,
  type FileChooser,
  type Locator,
  type Page,
} from '@playwright/test';
import { Buffer } from 'node:buffer';

import { FakeApi } from '../src/test/fake-api';

/** A synthetic one-pixel PNG, used for chosen files and for the renditions. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOIUz8HAAI6AVQyxXL1AAAAAElFTkSuQmCC',
  'base64',
);

/** Answers the renditions of every photo. */
export async function serveRenditions(page: Page) {
  await page.route(/\/api\/photos\/[^/]+\/(small|medium|large)$/, (route) =>
    route.fulfill({ contentType: 'image/png', body: PNG }),
  );
}

/**
 * Does what opens a file chooser, and returns the chooser.
 * Playwright turns its hold on file choosers on without waiting for the browser. When the page is busy, a key or a
 * click can reach it first, and then the event never comes (#183). An answer from the page means the hold is on.
 */
export async function openFileChooser(
  page: Page,
  open: () => Promise<void>,
): Promise<FileChooser> {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 5000 }),
    page.evaluate(() => undefined).then(open),
  ]);
  return chooser;
}

/** Opens the file chooser with "Thêm ảnh" by keyboard, and chooses invented photos. */
export async function choosePhotosByKeyboard(
  page: Page,
  area: Locator,
  count: number,
) {
  await tabTo(page, area.getByRole('button', { name: 'Thêm ảnh' }));
  const chooser = await openFileChooser(page, () =>
    page.keyboard.press('Space'),
  );
  await chooser.setFiles(
    Array.from({ length: count }, (_, index) => ({
      name: `sample-${index + 1}.png`,
      mimeType: 'image/png',
      buffer: PNG,
    })),
  );
}

/** Puts a simulated API in front of the page. What it does not answer would reach a closed port. */
export async function simulateApi(page: Page): Promise<FakeApi> {
  const api = new FakeApi();

  // Not `**/api/**`, which would also match the source files in `src/api`
  const isApi = (url: URL) => url.pathname.startsWith('/api/');
  await page.route(isApi, async (route) => {
    const request = route.request();
    const answer = await api.answer({
      method: request.method(),
      path: new URL(request.url()).pathname,
      query: new URL(request.url()).search,
      headers: request.headers(),
      body: request.postData(),
    });

    if (answer === 'no connection') {
      await route.abort('connectionfailed');
    } else if (typeof answer.body === 'string') {
      await route.fulfill({
        status: answer.status,
        contentType: 'text/html',
        body: answer.body,
      });
    } else {
      await route.fulfill({
        status: answer.status,
        contentType: 'application/json',
        body: answer.body === undefined ? '' : JSON.stringify(answer.body),
      });
    }
  });

  return api;
}

export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** The size of text that a person has chosen in their browser. Goes before the page is opened. */
export async function setTextSize(page: Page, percent: number) {
  await page.addInitScript((size) => {
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.style.fontSize = `${size}%`;
    });
  }, percent);
}

/** Can be seen without scrolling, and the bar at the bottom of a small screen does not cover it. */
export async function expectOnFirstScreen(page: Page, part: Locator) {
  await expect(part).toBeInViewport({ ratio: 1 });
  const bar = page.getByRole('navigation', { name: 'Thanh điều hướng' });
  if ((await bar.isVisible()) === true) {
    const box = (await part.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(
      (await bar.boundingBox())!.y,
    );
  }
}

/** Every control is at least 44 px high (VIS-11) and lies inside the screen. */
export async function expectUsableControls(page: Page, area: Locator) {
  await expect(area).toBeVisible();
  const width = page.viewportSize()?.width ?? 0;
  // A radio button is reached through its label, which is what must be large enough
  const controls = area
    .locator(
      'a, button, input:not([type="radio"]), textarea, label:has(input[type="radio"])',
    )
    .locator('visible=true');
  // Waits, because a page that is still loading can have the area without its controls
  await expect(controls).not.toHaveCount(0);

  for (const control of await controls.all()) {
    const box = await control.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
  }
}

/** Presses Tab until the control has the focus, as a person without a mouse does. */
export async function tabTo(page: Page, control: Locator) {
  await expect(control).toBeVisible();
  for (let presses = 0; presses < 40; presses += 1) {
    const isFocused = await control.evaluate(
      (element) => element === document.activeElement,
    );
    if (isFocused === true) {
      return;
    }

    await page.keyboard.press('Tab');
  }

  await expect(control).toBeFocused();
}
